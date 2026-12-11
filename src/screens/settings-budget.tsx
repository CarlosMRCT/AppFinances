import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { Avatar, Button, EmptyState, MoneyField, RowList, Segmented, Text, useToast } from '@/components/ui';
import { useHousehold } from '@/lib/household';
import { useBudgets, useCategories, useCopyBudgets, useSetBudget } from '@/lib/ledger';
import { addMonths, formatMonth, monthName } from '@/lib/month';
import { usePeriod } from '@/lib/use-period';

/**
 * Ajustes > Orçamento: valor esperado por categoria de saída, por mês e por
 * visão (orçamento de uma pessoa ou do casal). Salva ao sair do campo.
 */
export function BudgetSettingsScreen() {
  const period = usePeriod();
  const { householdId } = useHousehold();
  const categories = useCategories();
  const budgets = useBudgets(period.month, period.personId, period.ready);
  const copy = useCopyBudgets();
  const { toast } = useToast();

  const whose = period.personId ? `de ${period.person.name}` : 'do casal';
  const previous = monthName(addMonths(period.month, -1));

  const copyPrevious = async () => {
    try {
      const copied = await copy.mutateAsync({ month: period.month, ownerId: period.personId });
      toast(copied > 0 ? `Copiado de ${previous}` : `Nada para copiar de ${previous}`);
    } catch (e) {
      console.error(e);
      toast('Não deu para copiar. Tente de novo.');
    }
  };

  const expenseCategories = (categories.data ?? []).filter((c) => c.kind === 'expense');

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Text variant="title">Orçamento</Text>
        <Text variant="caption">Quanto se espera gastar em cada categoria. Zero fica como “sem limite”.</Text>
      </div>

      <div className="flex flex-col gap-3">
        <div className="-ml-2 flex items-center">
          <button
            type="button"
            onClick={period.previousMonth}
            className="inline-flex size-8 items-center justify-center rounded-field text-ink-soft hover:bg-sand hover:text-ink"
            aria-label="Mês anterior">
            <CaretLeftIcon size={16} aria-hidden />
          </button>
          <p className="px-1 text-[14px] leading-5 font-medium text-ink" aria-live="polite">
            {formatMonth(period.month)}
          </p>
          <button
            type="button"
            onClick={period.nextMonth}
            className="inline-flex size-8 items-center justify-center rounded-field text-ink-soft hover:bg-sand hover:text-ink"
            aria-label="Próximo mês">
            <CaretRightIcon size={16} aria-hidden />
          </button>
        </div>
        <Segmented
          label="Orçamento de"
          value={period.person.slug}
          onChange={period.setView}
          options={period.people.map((p) => ({
            value: p.slug,
            label: p.name,
            leading: <Avatar person={p} size="xs" decorative />,
          }))}
        />
      </div>

      {!period.ready || categories.isPending || budgets.isPending ? (
        <Text tone="soft">Carregando…</Text>
      ) : !householdId ? (
        <EmptyState>Sua conta ainda não está ligada a uma casa.</EmptyState>
      ) : categories.isError || budgets.isError ? (
        <EmptyState>Não deu para carregar o orçamento. Confira a conexão.</EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Text variant="caption">
              Orçamento {whose} em {monthName(period.month)}
            </Text>
            <Button variant="secondary" size="sm" loading={copy.isPending} onClick={() => void copyPrevious()}>
              Copiar do mês anterior
            </Button>
          </div>
          {expenseCategories.length === 0 ? (
            <EmptyState>Nenhuma categoria de saída cadastrada.</EmptyState>
          ) : (
            <RowList>
              {expenseCategories.map((c) => (
                <BudgetRow
                  // Remonta quando o valor salvo muda (ex.: depois de copiar do mês anterior).
                  key={`${c.id}-${period.month}-${period.personId}-${budgets.data.get(c.id) ?? 0}`}
                  categoryId={c.id}
                  name={c.name}
                  saved={budgets.data.get(c.id) ?? 0}
                  month={period.month}
                  ownerId={period.personId}
                />
              ))}
            </RowList>
          )}
        </>
      )}
    </div>
  );
}

function BudgetRow({
  categoryId,
  name,
  saved,
  month,
  ownerId,
}: {
  categoryId: string;
  name: string;
  saved: number;
  month: string;
  ownerId: string | null;
}) {
  const [cents, setCents] = useState(saved);
  const setBudget = useSetBudget();
  const { toast } = useToast();

  const commit = async () => {
    if (cents === saved) return;
    try {
      await setBudget.mutateAsync({ month, ownerId, categoryId, cents });
    } catch (e) {
      console.error(e);
      setCents(saved);
      toast(`Não deu para salvar ${name}. Tente de novo.`);
    }
  };

  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-2">
      <span className="min-w-0 flex-1 truncate text-[15px] leading-6 text-ink">{name}</span>
      <MoneyField
        label={`Esperado em ${name}`}
        hideLabel
        value={cents}
        onChange={setCents}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="w-36 shrink-0"
      />
    </div>
  );
}
