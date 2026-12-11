import { CaretRightIcon, CheckCircleIcon, ClipboardTextIcon, FileTextIcon, ImageIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import {
  attachmentIcon,
  attachmentSubtitle,
  AttachSourceButtons,
  confirmDeleteAttachment,
  useOpenAttachment,
  usePickAttachment,
} from '@/components/attachments';
import { DebtActionsSheet, DebtFormSheet, monthSlash } from '@/components/debt-sheets';
import { ImportReview } from '@/components/import-review';
import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Money,
  Row,
  Screen,
  Section,
  Text,
  useToast,
} from '@/components/ui';
import {
  useArchiveAttachment,
  useDeleteAttachment,
  useUnclassifiedAttachments,
  useUploadAttachment,
} from '@/hooks/use-attachments';
import { useDebtsOverview, type DebtLine, type ReliefMonth } from '@/hooks/use-debts';
import { COUPLE, useHousehold, useViewMember } from '@/hooks/use-household';
import {
  ATTACHMENT_KIND_LABELS,
  DOCUMENT_KINDS,
  pickStatementFile,
  type AttachmentKind,
  type AttachmentSource,
} from '@/lib/attachments';
import { parseStatement, sampleStatement, type ParseResult } from '@/lib/import/parse';
import { formatBRL } from '@/lib/money';
import { formatMonthShort } from '@/lib/month';
import { useLaunch } from '@/providers/launch-provider';
import { usePeriod } from '@/providers/period-provider';
import { colors, space } from '@/theme';

type Review = { parsed: ParseResult; sourceLabel: string; demo: boolean; key: number };

export default function ImportScreen() {
  const [review, setReview] = useState<Review | null>(null);
  const startReview = (parsed: ParseResult, sourceLabel: string, demo = false) =>
    setReview((current) => ({ parsed, sourceLabel, demo, key: (current?.key ?? 0) + 1 }));

  if (review) {
    return (
      <Screen title="Importar extrato">
        <ImportReview
          key={review.key}
          parsed={review.parsed}
          sourceLabel={review.sourceLabel}
          demo={review.demo}
          onCancel={() => setReview(null)}
          onDone={() => setReview(null)}
        />
      </Screen>
    );
  }

  return (
    <Screen title="Importar & Dívidas">
      <Unclassified />
      <ImportEntries onParsed={startReview} />
      <Debts />
      <Relief />
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// A classificar
// ---------------------------------------------------------------------------

/** Documentos sem lançamento. "Lançar" abre o lançamento já ligado ao documento. */
function Unclassified() {
  const list = useUnclassifiedAttachments();
  const archive = useArchiveAttachment();
  const remove = useDeleteAttachment();
  const open = useOpenAttachment();
  const toast = useToast();
  const { openLaunch } = useLaunch();

  const items = list.data ?? [];
  if (items.length === 0) return null;

  return (
    <Section title="A classificar">
      <Card flush>
        {items.map((a, index) => (
          <Row
            key={a.id}
            last={index === items.length - 1}
            leading={attachmentIcon(a.mime_type)}
            title={a.file_name ?? 'Documento'}
            subtitle={attachmentSubtitle(a)}
            onPress={() => open(a)}
            onLongPress={() =>
              Alert.alert(a.file_name ?? 'Documento', 'O que fazer com este documento?', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Só guardar',
                  onPress: () =>
                    archive
                      .mutateAsync({ id: a.id, archived: true })
                      .then(() => toast.show('Guardado em Documentos'))
                      .catch(() => toast.show('Não foi possível guardar')),
                },
                {
                  text: 'Apagar',
                  style: 'destructive',
                  onPress: () =>
                    confirmDeleteAttachment(a, () => remove.mutateAsync(a), () => toast.show('Não deu para apagar')),
                },
              ])
            }
            accessibilityLabel={`${a.file_name ?? 'Documento'}. Abrir. Toque longo para guardar ou apagar`}
            trailing={<Button size="small" title="Lançar" onPress={() => openLaunch({ mode: 'new', attachment: a })} />}
          />
        ))}
      </Card>
      <Text variant="caption" color="inkSoft">
        Toque em Lançar para virar lançamento. Toque longo para só guardar ou apagar.
      </Text>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Entradas: colar texto, arquivo, foto ou PDF
// ---------------------------------------------------------------------------

const caret = <CaretRightIcon size={16} color={colors.inkSoft} />;

function ImportEntries({
  onParsed,
}: {
  onParsed: (parsed: ParseResult, sourceLabel: string, demo?: boolean) => void;
}) {
  const toast = useToast();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [readingFile, setReadingFile] = useState(false);

  const pickFile = async () => {
    setReadingFile(true);
    try {
      const file = await pickStatementFile();
      if (!file) return;
      const parsed = parseStatement(file.text);
      if (parsed.lines.length === 0) {
        toast.show('Não reconheci o arquivo. Use o CSV ou OFX exportado pelo app do banco.');
        return;
      }
      onParsed(parsed, file.name);
    } catch {
      toast.show('Não deu para ler o arquivo');
    } finally {
      setReadingFile(false);
    }
  };

  return (
    <Section title="Importar extrato">
      <Card flush>
        <Row
          title="Colar texto"
          subtitle="Linhas copiadas do app do Nubank ou do Itaú"
          leading={<ClipboardTextIcon size={22} color={colors.ink} />}
          trailing={caret}
          onPress={() => {
            setFormKey((k) => k + 1);
            setPasteOpen(true);
          }}
        />
        <Row
          title="Arquivo CSV ou OFX"
          subtitle="Extrato da conta ou fatura do Nubank"
          leading={<FileTextIcon size={22} color={colors.ink} />}
          trailing={readingFile ? <ActivityIndicator color={colors.forest} /> : caret}
          onPress={() => void pickFile()}
        />
        <Row
          last
          title="Foto ou PDF"
          subtitle="Nota, contracheque, comprovante: fica guardado"
          leading={<ImageIcon size={22} color={colors.ink} />}
          trailing={caret}
          onPress={() => {
            setFormKey((k) => k + 1);
            setDocOpen(true);
          }}
        />
      </Card>
      <Button
        variant="text"
        title="Testar com exemplo"
        onPress={() => onParsed(parseStatement(sampleStatement()), 'Exemplo com dados fictícios', true)}
      />

      <BottomSheet open={pasteOpen} onClose={() => setPasteOpen(false)} title="Colar texto" scrollable>
        <PasteForm
          key={formKey}
          onParsed={(parsed) => {
            setPasteOpen(false);
            onParsed(parsed, 'Texto colado');
          }}
        />
      </BottomSheet>

      <BottomSheet open={docOpen} onClose={() => setDocOpen(false)} title="Foto ou PDF">
        <DocumentForm key={formKey} onDone={() => setDocOpen(false)} />
      </BottomSheet>
    </Section>
  );
}

function PasteForm({ onParsed }: { onParsed: (parsed: ParseResult) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const read = () => {
    const parsed = parseStatement(text);
    if (parsed.lines.length === 0) {
      setError('Não achei lançamentos. Cada um precisa de data e valor, como "05/12 Zaffari -87,30".');
      return;
    }
    onParsed(parsed);
  };

  return (
    <View style={styles.sheet}>
      <Text color="inkSoft">
        No app do banco, selecione e copie as linhas do extrato ou da fatura. Data, descrição e valor de cada uma.
      </Text>
      <Field
        inSheet
        label="Linhas do extrato"
        multiline
        textAlignVertical="top"
        placeholder={'05/12 Zaffari -87,30\n06/12 Pix recebido João 50,00'}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(null);
        }}
        style={styles.paste}
        error={error ?? undefined}
      />
      <Button title="Ler linhas" disabled={text.trim() === ''} onPress={read} />
    </View>
  );
}

/** Documento avulso: sobe sem lançamento e aparece em "A classificar". */
function DocumentForm({ onDone }: { onDone: () => void }) {
  const { householdId, me } = useHousehold();
  const [kind, setKind] = useState<AttachmentKind>('invoice');
  const pick = usePickAttachment();
  const upload = useUploadAttachment();
  const toast = useToast();

  const send = async (source: AttachmentSource) => {
    if (!householdId || !me.id) return;
    const file = await pick(source);
    if (!file) return;
    try {
      await upload.mutateAsync({ householdId, ownerId: me.id, file, kind, transactionId: null });
    } catch {
      toast.show('Não deu para enviar. Confira a conexão.');
      return;
    }
    toast.show('Guardado em A classificar');
    onDone();
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.chips}>
        {DOCUMENT_KINDS.map((k) => (
          <Chip key={k} label={ATTACHMENT_KIND_LABELS[k]} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>
      <AttachSourceButtons onPick={(s) => void send(s)} busy={upload.isPending} />
      <Text variant="caption" color="inkSoft">
        {upload.isPending ? 'Enviando…' : 'Foto vai comprimida. Depois vira lançamento com um toque, se precisar.'}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Dívidas
// ---------------------------------------------------------------------------

function Debts() {
  const { view } = usePeriod();
  const person = useViewMember(view);
  const { me, partner } = useHousehold();
  const overview = useDebtsOverview(person.id);
  const [form, setForm] = useState<{ open: boolean; debt: DebtLine | null; key: number }>({
    open: false,
    debt: null,
    key: 0,
  });
  const [acting, setActing] = useState<DebtLine | null>(null);

  const openForm = (debt: DebtLine | null) => setForm((f) => ({ open: true, debt, key: f.key + 1 }));
  const debts = overview.data?.debts ?? [];
  const ownerOf = (id: string) => (id === partner?.id ? partner : me);

  return (
    <Section title="Dívidas" right={<Button variant="text" title="Nova" onPress={() => openForm(null)} />}>
      {overview.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : overview.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void overview.refetch()}>
          Não deu para carregar as dívidas.
        </EmptyState>
      ) : debts.length === 0 ? (
        <EmptyState>Nenhuma dívida anotada. Empréstimo e financiamento entram aqui com as parcelas.</EmptyState>
      ) : (
        <Card flush>
          {debts.map((debt, index) => {
            const owner = ownerOf(debt.owner_id);
            const last = index === debts.length - 1;
            if (debt.status === 'paid') {
              // Quitada: discreta, só para lembrar.
              return (
                <Row
                  key={debt.id}
                  last={last}
                  leading={<CheckCircleIcon size={22} color={colors.forest} />}
                  title={`${debt.name} · quitado em ${debt.paid_month ? monthSlash(debt.paid_month) : '?'}`}
                  onPress={() => setActing(debt)}
                />
              );
            }
            return (
              <Row
                key={debt.id}
                last={last}
                leading={person.id === null ? <Avatar name={owner.name} color={owner.color} size={24} /> : undefined}
                title={debt.name}
                subtitle={`Parcela ${debt.paid_count} de ${debt.installments} · termina em ${formatMonthShort(debt.last_month)}`}
                onPress={() => setActing(debt)}
                trailing={
                  <View style={styles.amount}>
                    <Money cents={-debt.installment_cents} tone="neutral" />
                    <Text variant="caption" color="inkSoft">
                      por mês
                    </Text>
                  </View>
                }
              />
            );
          })}
        </Card>
      )}

      <DebtFormSheet
        open={form.open}
        debt={form.debt}
        formKey={form.key}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
      />
      <DebtActionsSheet debt={acting} onClose={() => setActing(null)} onEdit={(debt) => openForm(debt)} />
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Quando as parcelas acabam
// ---------------------------------------------------------------------------

function Relief() {
  const { view } = usePeriod();
  const person = useViewMember(view);
  const overview = useDebtsOverview(person.id);
  const timeline = overview.data?.timeline ?? [];

  return (
    <Section title="Quando as parcelas acabam">
      {overview.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : overview.isError ? null : timeline.length === 0 ? (
        <EmptyState>
          Nenhuma parcela em andamento. Dívidas e compras parceladas no cartão aparecem aqui no mês em que acabam.
        </EmptyState>
      ) : (
        <>
          <Card flush>
            {timeline.map((month, index) => (
              <ReliefBlock key={month.month} month={month} last={index === timeline.length - 1} />
            ))}
          </Card>
          <Text variant="caption" color="inkSoft">
            {`Mês da última parcela: do mês seguinte em diante, o valor fica livre. ${
              person.id === null ? `Visão ${COUPLE.name}: valores cheios.` : `Parcelado do Casal conta a parte de ${person.name}.`
            }`}
          </Text>
        </>
      )}
    </Section>
  );
}

function ReliefBlock({ month, last }: { month: ReliefMonth; last: boolean }) {
  return (
    <View style={[styles.reliefBlock, !last && styles.divider]}>
      <View style={styles.reliefHead}>
        <Text variant="label" style={styles.flex}>
          {formatMonthShort(month.month)}
        </Text>
        {month.relief_cents > 0 ? (
          <Text variant="caption" color="forest" style={styles.tabular}>
            {`libera ${formatBRL(month.relief_cents)}/mês`}
          </Text>
        ) : null}
      </View>
      {month.items.map((item) => (
        <View key={`${item.source}-${item.id}`} style={styles.reliefItem}>
          <Text color={item.counts ? 'ink' : 'inkSoft'} style={styles.flex}>
            {`fim ${item.source === 'debt' ? 'do' : 'da'} ${item.label} (${item.installments}/${item.installments})`}
          </Text>
          {item.counts ? (
            <Text variant="caption" color="inkSoft" style={styles.tabular}>
              {`libera ${formatBRL(item.amount_cents)}/mês`}
            </Text>
          ) : (
            <View style={styles.tag}>
              <Text variant="caption" color="inkSoft">
                {`${item.third_party_name ?? 'Terceiro'} · não conta`}
              </Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
  sheet: { gap: space[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  paste: { minHeight: 160, paddingTop: space[3] },
  amount: { alignItems: 'flex-end' },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  reliefBlock: { paddingHorizontal: space[4], paddingVertical: space[3], gap: space[2] },
  reliefHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  reliefItem: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  tag: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 4,
    paddingHorizontal: space[2],
  },
});
