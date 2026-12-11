-- =====================================================================
-- Morar juntos: simulação de custos da planilha.
--
-- - As premissas ficam em simulations.params (uma simulação por nome em
--   cada casa; a aba usa 'Morar juntos'). O app grava com upsert.
-- - O "hoje" de Mercado, Comida fora e Casa é a média real dos últimos
--   3 meses fechados, só de quem está logado (pessoais + a parte dele nos
--   lançamentos do Casal), calculada aqui a partir dos lançamentos.
-- - Meses antes do primeiro lançamento da casa não entram na média, para
--   um app recém-começado não dividir 1 mês de gastos por 3.
-- =====================================================================

create unique index simulations_household_name_key on public.simulations (household_id, name);

-- p_groups: {"groceries": ["<category uuid>", ...], "eating_out": [...], ...}
-- Retorno:
-- {
--   "months": ["2026-09", "2026-10", "2026-11"],  -- meses usados na média
--   "lines": {"groceries": 41230, "eating_out": 9870, ...}  -- média em centavos
-- }
-- Sem nenhum mês com dados, months vem vazio e as médias vêm 0.
create function public.living_together_baseline(p_groups jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_uid uuid := (select auth.uid());
  v_current public.month_key := public.current_month_key();
  v_first public.month_key;
  v_months public.month_key[];
  v_lines jsonb := '{}'::jsonb;
  v_key text;
  v_ids uuid[];
  v_total bigint;
  v_count integer;
begin
  if p_groups is null or jsonb_typeof(p_groups) <> 'object' then
    raise exception 'invalid_groups' using errcode = 'P0001';
  end if;

  select min(t.competence_month) into v_first
  from public.transactions t
  where t.household_id = v_household and t.status = 'done';

  select coalesce(array_agg(m order by m), '{}')
  into v_months
  from (
    select public.add_months(v_current, -d) as m
    from generate_series(1, 3) as d
  ) months
  where v_first is not null and m >= v_first;

  v_count := coalesce(array_length(v_months, 1), 0);

  for v_key in select jsonb_object_keys(p_groups) loop
    if jsonb_typeof(p_groups -> v_key) <> 'array' then
      raise exception 'invalid_groups' using errcode = 'P0001';
    end if;

    -- Só categorias de despesa da própria casa (ids de outra casa são ignorados).
    select coalesce(array_agg(c.id), '{}')
    into v_ids
    from public.categories c
    where c.household_id = v_household
      and c.kind = 'expense'
      and c.id::text in (select jsonb_array_elements_text(p_groups -> v_key));

    if v_count = 0 or cardinality(v_ids) = 0 then
      v_total := 0;
    else
      select coalesce(sum(l.share_cents), 0)::bigint
      into v_total
      from unnest(v_months) as m(month)
      cross join lateral public.month_lines(m.month, v_uid) l
      where l.kind = 'expense'
        and l.status = 'done'
        and l.category_id = any (v_ids);
    end if;

    v_lines := v_lines || jsonb_build_object(
      v_key,
      case when v_count = 0 then 0 else round(v_total::numeric / v_count)::bigint end
    );
  end loop;

  return jsonb_build_object('months', to_jsonb(v_months), 'lines', v_lines);
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.living_together_baseline(jsonb) from public, anon;
grant execute on function public.living_together_baseline(jsonb) to authenticated;
