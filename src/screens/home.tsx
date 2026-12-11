import { SealCheckIcon } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { TransactionAttachments } from '@/components/attachments';
import { ReconciliationPanel } from '@/components/reconciliation-panel';

import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Money,
  MoneyField,
  ProgressBar,
  Row,
  RowList,
  Screen,
  Section,
  SelectField,
  Sheet,
  Text,
  buttonClasses,
  useToast,
} from '@/components/ui';
import { COUPLE, memberById, useHousehold, type Person } from '@/lib/household';
import {
  PAYMENT_LABEL,
  useBudgetByCategory,
  useDeleteTransaction,
  useHomeSummary,
  useMonthEntries,
  useSavingsBoxes,
  useSettlePlanned,
  type HomeSummary,
  type MonthEntry,
  type TransactionStatus,
} from '@/lib/ledger';
import { formatBRL } from '@/lib/money';
import { currentMonth, formatDayLong, monthName, todaySaoPaulo, type MonthKey } from '@/lib/month';
import { reconciliationStatus, useReconciliation } from '@/lib/reconciliation';
import { savingsErrorMessage, useSavingsMove } from '@/lib/savings';
import { budgetTone, formatPct, monthTone } from '@/lib/semaphore';
import { usePeriod } from '@/lib/use-period';
import { useAuth } from '@/providers/auth-provider';
import { useLaunch } from '@/providers/launch-provider';

export function HomeScreen() {
  const period = usePeriod();
  const { householdId, members } = useHousehold();
  const { openLaunch } = useLaunch();

  if (!period.ready) {
    return (
      <Screen>
        <Text tone="soft">Carregando…</Text>
      </Screen>
    );
  }

  if (!householdId) {
    return (
      <Screen>
        <EmptyState>
          Sua conta ainda não está ligada a uma casa. Crie a casa ou entre com o código de convite para começar a lançar.
        </EmptyState>
      </Screen>
    );
  }

  return (
    <Screen>
      <SummarySection person={period.person} personId={period.personId} month={period.month} members={members} />
      <MovementsSection
        month={period.month}
        personId={period.personId}
        members={members}
        onLaunch={() => openLaunch(period.personId)}
      />
      <CategorySection month={period.month} personId={period.personId} />
    </Screen>
  );
}

// -----------------------------------------------------------------------------
// Card principal e blocos curtos
// -----------------------------------------------------------------------------

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      }>
      Não deu para carregar. Confira a conexão.
    </EmptyState>
  );
}

function SummarySection({
  person,
  personId,
  month,
  members,
}: {
  person: Person;
  personId: string | null;
  month: string;
  members: Person[];
}) {
  const summary = useHomeSummary(month, personId);
  // A conferência é sempre de quem está logado, em qualquer visão.
  const reconciliation = useReconciliation(month);
  const { session } = useAuth();
  const [bankOpen, setBankOpen] = useState(false);

  if (summary.isPending) return <Text tone="soft">Carregando…</Text>;
  if (summary.isError) return <LoadError onRetry={() => void summary.refetch()} />;
  const s = summary.data;
  const rec = reconciliation.data;
  const status = rec ? reconciliationStatus(rec) : null;
  // O selo fala da conta de quem está logado: aparece na visão dele e na do casal.
  const ownView = personId === null || personId === session?.user.id;
  const checked = ownView && rec?.difference_cents === 0;

  return (
    <div className="flex flex-col gap-3">
      <Card flush>
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[15px] leading-6 text-ink-soft">Livre para gastar · {person.name}</p>
            {checked ? <CheckedSeal /> : null}
          </div>
          <p>
            <Money cents={s.free_cents} size="display" tone={s.free_cents < 0 ? 'auto' : 'neutral'} />
          </p>
          <ProgressBar
            className="mt-4"
            ariaLabel="Quanto do dinheiro do mês já foi"
            spentPct={s.spent_pct}
            committedPct={s.committed_pct}
            tone={s.spent_pct === null ? 'forest' : monthTone(s.spent_pct)}
            emptyText="sem entradas no mês"
            footer={
              <span className="flex flex-wrap justify-between gap-x-3">
                <span className="tabular">Base {formatBRL(s.base_cents)}</span>
                {s.spent_pct !== null ? (
                  <span className="tabular">
                    {formatPct(s.spent_pct)} gasto
                    {s.committed_pct !== null && s.committed_pct > s.spent_pct
                      ? ` · ${formatPct(s.committed_pct)} comprometido`
                      : ''}
                  </span>
                ) : null}
              </span>
            }
          />
          <p className="tabular mt-2 text-[13px] leading-5 text-ink-soft">
            Já gasto {formatBRL(s.spent_cents)} · Comprometido {formatBRL(s.committed_cents)}
          </p>
        </div>
        <div className="border-t border-line">
          <Row
            onClick={() => setBankOpen(true)}
            title="Conferência com o banco"
            trailing={
              status ? (
                <span
                  className={`tabular text-[13px] leading-5 ${
                    status.tone === 'forest'
                      ? 'font-medium text-forest'
                      : status.tone === 'terracotta'
                        ? 'font-medium text-terracotta'
                        : 'text-ink-soft'
                  }`}>
                  {status.text}
                </span>
              ) : null
            }
          />
        </div>
      </Card>

      <LeftoverSuggestion
        key={`${month}-${person.slug}`}
        month={month}
        freeCents={s.free_cents}
        person={person}
        personId={personId}
      />

      <QuickBlocks summary={s} members={members} />

      <Sheet open={bankOpen} onOpenChange={setBankOpen} title="Conferência com o banco">
        {bankOpen ? <ReconciliationPanel month={month} /> : null}
      </Sheet>
    </div>
  );
}

/** Carimbo do card principal: saldo calculado igual ao do banco. */
function CheckedSeal() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-field border border-forest px-2 py-0.5 text-[12px] leading-5 font-semibold tracking-[0.06em] text-forest uppercase">
      <SealCheckIcon size={14} aria-hidden />
      Conferido
    </span>
  );
}

// -----------------------------------------------------------------------------
// Sobra do mês: "Sobrou R$ X. Guardar na caixinha?"
// -----------------------------------------------------------------------------

/** Dias antes do fim do mês em que a sugestão já aparece. */
const LEFTOVER_DAYS_BEFORE_END = 4;

function isMonthEnding(month: MonthKey): boolean {
  const current = currentMonth();
  if (month < current) return true;
  if (month > current) return false;
  const [year, m] = month.split('-').map(Number) as [number, number];
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return Number(todaySaoPaulo().slice(8, 10)) >= lastDay - LEFTOVER_DAYS_BEFORE_END;
}

function dismissKey(month: MonthKey, person: Person) {
  return `sobra-dispensada:${month}:${person.slug}`;
}

function LeftoverSuggestion({
  month,
  freeCents,
  person,
  personId,
}: {
  month: MonthKey;
  freeCents: number;
  person: Person;
  personId: string | null;
}) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(dismissKey(month, person)) === '1');
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const { toast } = useToast();

  if (dismissed || freeCents <= 0 || !isMonthEnding(month)) return null;

  return (
    <Card tone="sand" className="flex flex-col gap-3">
      <Text>
        Sobrou <span className="tabular font-medium">{formatBRL(freeCents)}</span> em {monthName(month)}. Guardar na
        caixinha?
      </Text>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() => {
            setFormKey((k) => k + 1);
            setOpen(true);
          }}>
          Guardar
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            localStorage.setItem(dismissKey(month, person), '1');
            setDismissed(true);
          }}>
          Agora não
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title="Guardar a sobra">
        <LeftoverForm
          key={formKey}
          month={month}
          freeCents={freeCents}
          personId={personId}
          onDone={() => {
            setOpen(false);
            toast('Guardado');
          }}
        />
      </Sheet>
    </Card>
  );
}

function LeftoverForm({
  month,
  freeCents,
  personId,
  onDone,
}: {
  month: MonthKey;
  freeCents: number;
  personId: string | null;
  onDone: () => void;
}) {
  const { search } = useLocation();
  const { session } = useAuth();
  const boxes = useSavingsBoxes();
  const deposit = useSavingsMove('in');
  const [cents, setCents] = useState(freeCents);
  const [boxId, setBoxId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (boxes.isPending) return <Text tone="soft">Carregando…</Text>;
  if (boxes.isError) return <Text tone="terracotta">Não deu para carregar as caixinhas.</Text>;
  if (boxes.data.length === 0) {
    return (
      <EmptyState
        action={
          <Link to={`/ajustes/caixinha${search}`} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
            Criar caixinha
          </Link>
        }>
        Nenhuma caixinha cadastrada ainda. Crie uma em Ajustes, com a instituição e a meta.
      </EmptyState>
    );
  }

  // Padrão: a primeira caixinha da pessoa da visão (no Casal, de quem está logado).
  const preferred = personId ?? session?.user.id;
  const selected = boxId ?? (boxes.data.find((b) => b.owner_id === preferred) ?? boxes.data[0])?.id ?? '';

  const confirm = async () => {
    if (cents <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    setError(null);
    try {
      // Data de hoje, competência do mês da sobra: a saída conta no mês que sobrou.
      await deposit.mutateAsync({ boxId: selected, amountCents: cents, date: todaySaoPaulo(), competenceMonth: month });
      onDone();
    } catch (e) {
      console.error(e);
      setError(savingsErrorMessage(e, 'Não deu para guardar. Confira a conexão e tente de novo.'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <SelectField
        label="Caixinha"
        value={selected}
        onChange={(e) => setBoxId(e.target.value)}
        options={boxes.data.map((b) => ({
          value: b.id,
          label: b.institution ? `${b.name} · ${b.institution}` : b.name,
        }))}
      />
      <MoneyField
        label="Quanto guardar"
        value={cents}
        onChange={(next) => {
          setCents(next);
          setError(null);
        }}
        error={error ?? undefined}
        hint={`Conta como saída de ${monthName(month)}, o mês que sobrou.`}
      />
      <Button block loading={deposit.isPending} onClick={() => void confirm()}>
        Guardar
      </Button>
    </div>
  );
}

function Block({ label, value, detail, to }: { label: string; value: ReactNode; detail?: ReactNode; to?: string }) {
  const body = (
    <>
      <span className="block text-[13px] leading-5 text-ink-soft">{label}</span>
      <span className="mt-1 block text-[15px] leading-5 font-medium text-ink">{value}</span>
      {detail ? <span className="mt-1 line-clamp-2 block text-[13px] leading-5 text-ink-soft">{detail}</span> : null}
    </>
  );
  const classes = 'block min-w-0 rounded-card border border-line bg-surface p-3 text-left';
  return to ? (
    <Link to={to} className={`${classes} transition-colors duration-150 hover:bg-sand`}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

function QuickBlocks({ summary: s, members }: { summary: HomeSummary; members: Person[] }) {
  const { search } = useLocation();
  const debtor = memberById(members, s.settlement_debtor);
  const creditor = memberById(members, s.settlement_creditor);

  return (
    <div className="grid grid-cols-3 gap-2">
      <Block
        label="Caixinha"
        to={`/ajustes/caixinha${search}`}
        value={<span className="tabular">{formatBRL(s.savings_balance_cents)}</span>}
        detail={s.savings_institutions.length > 0 ? s.savings_institutions.join(', ') : 'Sem instituição'}
      />
      <Block
        label="Acerto do casal"
        value={
          s.settlement_cents > 0 && debtor && creditor ? (
            <span className="tabular">
              {debtor.name} deve {formatBRL(s.settlement_cents)} para {creditor.name}
            </span>
          ) : (
            'Tudo acertado'
          )
        }
      />
      <Block
        label="Fixos do mês"
        to={`/ajustes/fixos${search}`}
        value={<span className="tabular">{formatBRL(s.fixed_total_cents)}</span>}
        detail={
          s.fixed_names.length > 0
            ? `${s.fixed_names.join(', ')}${s.fixed_count > s.fixed_names.length ? '…' : ''}`
            : 'Nenhum fixo'
        }
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Movimentações
// -----------------------------------------------------------------------------

const FILTERS: { value: TransactionStatus | null; label: string }[] = [
  { value: null, label: 'Todos' },
  { value: 'planned', label: 'Previstos' },
  { value: 'done', label: 'Realizados' },
];

function groupByDay(entries: MonthEntry[]): { date: string; total: number; rows: MonthEntry[] }[] {
  const groups: { date: string; total: number; rows: MonthEntry[] }[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.date === entry.date) last.rows.push(entry);
    // O total do dia vem pronto do banco (day_total_cents), igual em todas as linhas do dia.
    else groups.push({ date: entry.date, total: entry.day_total_cents, rows: [entry] });
  }
  return groups;
}

function entrySubtitle(entry: MonthEntry): string {
  const category =
    entry.category_name ??
    (entry.kind === 'savings_in'
      ? 'Para a caixinha'
      : entry.kind === 'savings_out'
        ? 'Resgate da caixinha'
        : 'Sem categoria');
  return `${category} · ${PAYMENT_LABEL[entry.payment_method]}`;
}

function entryOwner(entry: MonthEntry, members: Person[]): Person {
  if (entry.scope === 'shared') return COUPLE;
  return memberById(members, entry.owner_id) ?? COUPLE;
}

function MovementsSection({
  month,
  personId,
  members,
  onLaunch,
}: {
  month: string;
  personId: string | null;
  members: Person[];
  onLaunch: () => void;
}) {
  const [status, setStatus] = useState<TransactionStatus | null>(null);
  const entries = useMonthEntries(month, personId, status);
  const [selected, setSelected] = useState<MonthEntry | null>(null);
  const mes = monthName(month);

  let content: ReactNode;
  if (entries.isPending) {
    content = <Text tone="soft">Carregando…</Text>;
  } else if (entries.isError) {
    content = <LoadError onRetry={() => void entries.refetch()} />;
  } else if (entries.data.length === 0) {
    content =
      status === null ? (
        <EmptyState
          action={
            <Button variant="secondary" size="sm" onClick={onLaunch}>
              Lançar o primeiro
            </Button>
          }>
          Nada lançado em {mes} ainda. Comece pelo que já entrou na conta, como o salário, e o saldo aparece aqui.
        </EmptyState>
      ) : (
        <EmptyState>{status === 'planned' ? `Nenhum previsto em ${mes}.` : `Nada realizado em ${mes} ainda.`}</EmptyState>
      );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        {groupByDay(entries.data).map((group) => (
          <div key={group.date} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3 px-1">
              <span className="text-[13px] leading-5 font-medium text-ink-soft first-letter:uppercase">
                {formatDayLong(group.date)}
              </span>
              <Money cents={group.total} size="caption" tone="neutral" />
            </div>
            <RowList>
              {group.rows.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  showOwner={personId === null}
                  owner={entryOwner(entry, members)}
                  inPersonView={personId !== null}
                  onSelect={() => setSelected(entry)}
                />
              ))}
            </RowList>
          </div>
        ))}
      </div>
    );
  }

  return (
    <Section label="Movimentações">
      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filtrar movimentações">
        {FILTERS.map((f) => (
          <Chip key={f.label} selected={status === f.value} onClick={() => setStatus(f.value)}>
            {f.label}
          </Chip>
        ))}
      </div>
      {content}
      <PlannedSheet entry={selected?.status === 'planned' ? selected : null} onClose={() => setSelected(null)} />
      <DoneSheet entry={selected?.status === 'done' ? selected : null} onClose={() => setSelected(null)} />
    </Section>
  );
}

function EntryRow({
  entry,
  showOwner,
  owner,
  inPersonView,
  onSelect,
}: {
  entry: MonthEntry;
  showOwner: boolean;
  owner: Person;
  inPersonView: boolean;
  onSelect: () => void;
}) {
  const planned = entry.status === 'planned';
  const inflow = entry.signed_view_cents > 0;
  const shareNote = inPersonView && entry.scope === 'shared' ? 'parte da casa' : null;
  const caption = [planned ? 'previsto' : null, shareNote].filter(Boolean).join(' · ') || undefined;

  return (
    <Row
      onClick={onSelect}
      leading={showOwner ? <Avatar person={owner} /> : undefined}
      title={entry.description}
      subtitle={entrySubtitle(entry)}
      trailing={
        <Money
          cents={entry.signed_view_cents}
          tone={planned ? 'planned' : inflow ? 'auto' : 'neutral'}
          signed={inflow}
        />
      }
      trailingCaption={caption}
    />
  );
}

/** Previsto: "Aconteceu?", com o valor editável e "Dar baixa". */
function PlannedSheet({ entry, onClose }: { entry: MonthEntry | null; onClose: () => void }) {
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()} title="Aconteceu?">
      {entry ? <PlannedForm key={entry.id} entry={entry} onClose={onClose} /> : null}
    </Sheet>
  );
}

function PlannedForm({ entry, onClose }: { entry: MonthEntry; onClose: () => void }) {
  const [cents, setCents] = useState(entry.amount_cents);
  const [error, setError] = useState<string | null>(null);
  const settle = useSettlePlanned();
  const { openEdit } = useLaunch();
  const { toast } = useToast();

  const confirm = async () => {
    if (cents <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    // Previsto com data futura vira realizado hoje; com data passada, fica na data prevista.
    const today = todaySaoPaulo();
    try {
      await settle.mutateAsync({ id: entry.id, amountCents: cents, date: entry.date > today ? today : entry.date });
      onClose();
      toast('Baixa feita');
    } catch (e) {
      console.error(e);
      setError('Não deu para dar baixa. Tente de novo.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Text>{entry.description}</Text>
        <Text variant="caption">
          {entrySubtitle(entry)} · previsto para {formatDayLong(entry.date)}
        </Text>
      </div>
      <MoneyField
        label={entry.scope === 'shared' ? 'Valor total' : 'Valor'}
        value={cents}
        onChange={(next) => {
          setCents(next);
          setError(null);
        }}
        error={error ?? undefined}
        hint={entry.scope === 'shared' ? 'Valor cheio; a divisão do casal se mantém.' : undefined}
      />
      <Button block loading={settle.isPending} onClick={() => void confirm()}>
        Dar baixa
      </Button>
      <Button
        variant="text"
        className="self-center"
        onClick={() => {
          onClose();
          openEdit(entry);
        }}>
        Editar lançamento
      </Button>
    </div>
  );
}

/** Realizado: editar, duplicar, excluir. */
function DoneSheet({ entry, onClose }: { entry: MonthEntry | null; onClose: () => void }) {
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()} title={entry?.description ?? 'Lançamento'}>
      {entry ? <DoneActions key={entry.id} entry={entry} onClose={onClose} /> : null}
    </Sheet>
  );
}

function DoneActions({ entry, onClose }: { entry: MonthEntry; onClose: () => void }) {
  const { openEdit, openDuplicate } = useLaunch();
  const remove = useDeleteTransaction();
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destroy = async () => {
    try {
      await remove.mutateAsync(entry.id);
      onClose();
      toast('Excluído');
    } catch (e) {
      console.error(e);
      setError('Não deu para excluir. Tente de novo.');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Text variant="caption">
          {formatDayLong(entry.date)} · {entrySubtitle(entry)}
        </Text>
        <Money cents={entry.amount_cents} tone="neutral" />
      </div>
      <TransactionAttachments transactionId={entry.id} date={entry.date} />
      <Button
        variant="secondary"
        block
        onClick={() => {
          onClose();
          openEdit(entry);
        }}>
        Editar
      </Button>
      <Button
        variant="secondary"
        block
        onClick={() => {
          onClose();
          openDuplicate(entry);
        }}>
        Duplicar
      </Button>
      {confirming ? (
        <div className="flex flex-col gap-2 rounded-card bg-sand p-3">
          <Text>Excluir “{entry.description}”? Não dá para desfazer.</Text>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="flex-1 border-terracotta text-terracotta"
              loading={remove.isPending}
              onClick={() => void destroy()}>
              Excluir
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>
              Manter
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="text" className="self-center text-terracotta" onClick={() => setConfirming(true)}>
          Excluir
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-[14px] leading-5 text-terracotta">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Por categoria
// -----------------------------------------------------------------------------

function CategorySection({ month, personId }: { month: string; personId: string | null }) {
  const { search } = useLocation();
  const budget = useBudgetByCategory(month, personId);
  const editLink = (
    <Link to={`/ajustes/orcamento${search}`} className={buttonClasses({ variant: 'text', size: 'sm' })}>
      Editar orçamento
    </Link>
  );

  let content: ReactNode;
  if (budget.isPending) content = <Text tone="soft">Carregando…</Text>;
  else if (budget.isError) content = <LoadError onRetry={() => void budget.refetch()} />;
  else if (budget.data.length === 0) {
    content = (
      <EmptyState action={editLink}>
        Sem orçamento nem gastos por categoria em {monthName(month)}. Com o orçamento, dá para ver aqui quanto de cada
        categoria já foi.
      </EmptyState>
    );
  } else {
    content = (
      <Card className="flex flex-col gap-5">
        {budget.data.map((line) => (
          <ProgressBar
            key={line.category_id ?? 'sem-categoria'}
            ariaLabel={line.name}
            label={line.name}
            detail={`${formatBRL(line.spent_cents)} de ${formatBRL(line.expected_cents)}`}
            spentPct={line.spent_pct}
            tone={line.spent_pct === null ? 'forest' : budgetTone(line.spent_pct)}
            emptyText={`${formatBRL(line.spent_cents)} · sem limite`}
            footer={line.spent_pct !== null ? <span className="tabular">{formatPct(line.spent_pct)}</span> : undefined}
          />
        ))}
      </Card>
    );
  }

  return (
    <Section label="Por categoria" aside={budget.data && budget.data.length > 0 ? editLink : undefined}>
      {content}
    </Section>
  );
}
