import { CaretRightIcon, ClipboardTextIcon, FileArrowUpIcon, FileTextIcon } from '@phosphor-icons/react';
import { useRef, useState } from 'react';

import { AttachmentIcon, AttachmentPicker, AttachmentPreview } from '@/components/attachments';
import { DebtsAndRelief } from '@/components/debts';
import { ImportReview, type ReviewState } from '@/components/import-review';
import { Button, EmptyState, Row, RowList, Screen, Section, Segmented, Sheet, Text, useToast } from '@/components/ui';
import {
  ATTACHMENT_KIND_LABEL,
  attachmentTitle,
  useDeleteAttachment,
  usePrepareFiles,
  useUnclassifiedAttachments,
  useUpdateAttachment,
  useUploadAttachment,
  type Attachment,
  type AttachmentKind,
} from '@/lib/attachments';
import { useHousehold } from '@/lib/household';
import { parseStatement, readStatementFile, sampleStatement } from '@/lib/import/parse';
import { buildReviewItems } from '@/lib/import/review';
import { fetchExisting, loadImportContext } from '@/lib/import/use-import';
import { addDays, currentMonth, formatDayMonth, todaySaoPaulo } from '@/lib/month';
import { usePeriod } from '@/lib/use-period';
import { useAuth } from '@/providers/auth-provider';
import { useLaunch } from '@/providers/launch-provider';

export function ImportScreen() {
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const { personId, ready } = usePeriod();
  const { members, householdId } = useHousehold();
  const { toast } = useToast();
  const [review, setReview] = useState<ReviewState | null>(null);
  const [loading, setLoading] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Lê o conteúdo, cruza com o que já existe e abre a pré-visualização. */
  const start = async (content: string, sourceLabel: string) => {
    setLoading(true);
    try {
      const result = parseStatement(content);
      if (result.lines.length === 0) {
        toast('Não encontrei lançamentos aí. Confira se tem data e valor em cada linha.');
        return;
      }
      const dates = result.lines.map((l) => l.date).sort();
      // Fatura: a compra parcelada já lançada tem data de meses antes; a janela é maior.
      const margin = result.isCard ? 400 : 1;
      const [context, existing] = await Promise.all([
        loadImportContext(),
        fetchExisting(addDays(dates[0] ?? todaySaoPaulo(), -margin), addDays(dates[dates.length - 1] ?? todaySaoPaulo(), margin)),
      ]);
      const items = buildReviewItems(result.lines, {
        isCard: result.isCard,
        categories: context.categories,
        history: context.history,
        existing,
        defaultWhose: result.isCard ? 'owner' : me,
      });
      setReview({ result, items, sourceLabel });
      window.scrollTo({ top: 0 });
    } catch (error) {
      console.error(error);
      toast('Não deu para ler o extrato. Tente de novo.');
    } finally {
      setLoading(false);
    }
  };

  const onFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast('Arquivo grande demais para um extrato.');
      return;
    }
    await start(await readStatementFile(file), file.name);
  };

  if (!ready) {
    return (
      <Screen title="Importar & Dívidas">
        <Text tone="soft">Carregando…</Text>
      </Screen>
    );
  }

  if (!householdId) {
    return (
      <Screen title="Importar & Dívidas">
        <EmptyState>
          Sua conta ainda não está ligada a uma casa. Crie a casa ou entre com o código de convite para importar.
        </EmptyState>
      </Screen>
    );
  }

  if (review) {
    return (
      <Screen title="Importar extrato">
        <ImportReview
          review={review}
          onChange={(items) => setReview({ ...review, items })}
          onCancel={() => setReview(null)}
          onDone={(message) => {
            setReview(null);
            toast(message);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen title="Importar & Dívidas">
      <Unclassified personId={personId} />

      <Section label="Importar extrato">
        <RowList>
          <Row
            onClick={() => setPasteOpen(true)}
            leading={<ClipboardTextIcon size={22} className="text-ink-soft" aria-hidden />}
            title="Colar texto"
            wrapSubtitle
            subtitle="Linhas copiadas do app do Nubank ou do Itaú"
            trailing={<CaretRightIcon size={16} className="text-ink-soft" aria-hidden />}
          />
          <Row
            onClick={() => fileRef.current?.click()}
            leading={<FileArrowUpIcon size={22} className="text-ink-soft" aria-hidden />}
            title="Arquivo CSV ou OFX"
            wrapSubtitle
            subtitle="Extrato da conta ou fatura exportados pelo Nubank"
            trailing={<CaretRightIcon size={16} className="text-ink-soft" aria-hidden />}
          />
          <Row
            onClick={() => setDocOpen(true)}
            leading={<FileTextIcon size={22} className="text-ink-soft" aria-hidden />}
            title="Foto ou PDF"
            wrapSubtitle
            subtitle="Nota, contracheque, comprovante: fica guardado"
            trailing={<CaretRightIcon size={16} className="text-ink-soft" aria-hidden />}
          />
        </RowList>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.ofx,text/csv,application/x-ofx,application/ofx"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => void onFile(e.currentTarget)}
        />
        <div className="flex items-center justify-between gap-3">
          <Text variant="caption">{loading ? 'Lendo…' : 'Nada é gravado antes de você revisar.'}</Text>
          <Button
            variant="text"
            size="sm"
            className="shrink-0 whitespace-nowrap"
            disabled={loading}
            onClick={() => void start(sampleStatement(), 'Exemplo com dados fictícios')}>
            Testar com exemplo
          </Button>
        </div>
      </Section>

      <DebtsAndRelief personId={personId} members={members} />

      <Sheet open={pasteOpen} onOpenChange={setPasteOpen} title="Colar texto">
        <PasteForm
          loading={loading}
          onSubmit={(text) => {
            setPasteOpen(false);
            void start(text, 'Texto colado');
          }}
        />
      </Sheet>

      <Sheet open={docOpen} onOpenChange={setDocOpen} title="Foto ou PDF">
        <DocumentForm onDone={() => setDocOpen(false)} />
      </Sheet>
    </Screen>
  );
}

function PasteForm({ loading, onSubmit }: { loading: boolean; onSubmit: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="paste" className="text-[14px] leading-5 font-medium text-ink">
          Lançamentos
        </label>
        <textarea
          id="paste"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'05/12 Zaffari -187,45\n06/12 Pix recebido Fulano 50,00'}
          className="rounded-field border border-line bg-surface px-3 py-2 text-[16px] leading-6 text-ink placeholder:text-ink-soft/70 focus:border-forest"
        />
        <p className="text-[13px] leading-5 text-ink-soft">
          No app do banco, selecione as linhas do extrato e copie. Uma por lançamento ou em blocos (data, descrição,
          valor).
        </p>
      </div>
      <Button block loading={loading} disabled={text.trim() === ''} onClick={() => onSubmit(text)}>
        Ler extrato
      </Button>
    </div>
  );
}

const DOC_KINDS: { value: AttachmentKind; label: string }[] = [
  { value: 'invoice', label: 'Nota' },
  { value: 'payslip', label: 'Contracheque' },
  { value: 'receipt', label: 'Comprovante' },
  { value: 'other', label: 'Outro' },
];

/** Só guarda o documento: ele vai para "A classificar". */
function DocumentForm({ onDone }: { onDone: () => void }) {
  const [kind, setKind] = useState<AttachmentKind>('invoice');
  const upload = useUploadAttachment();
  const { prepare, preparing } = usePrepareFiles();
  const { toast } = useToast();

  const add = async (files: File[]) => {
    const ready = await prepare(files);
    if (ready.length === 0) return;
    try {
      for (const file of ready) await upload.mutateAsync({ file, month: currentMonth(), kind });
      toast(ready.length === 1 ? 'Guardado em A classificar' : `${ready.length} documentos em A classificar`);
      onDone();
    } catch (error) {
      console.error(error);
      toast('Não deu para enviar. Tente de novo.');
    }
  };

  const busy = preparing || upload.isPending;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-[14px] leading-5 font-medium text-ink">O que é</span>
        <Segmented label="O que é" value={kind} onChange={setKind} options={DOC_KINDS} />
      </div>
      <AttachmentPicker onFiles={(files) => void add(files)} disabled={busy} fileLabel="Escolher foto ou PDF" />
      <Text variant="caption">
        {busy
          ? 'Enviando…'
          : 'Por enquanto o documento só fica guardado. Ele aparece em A classificar, de onde vira lançamento com um toque.'}
      </Text>
    </div>
  );
}

/** Documentos sem lançamento, no topo da aba. */
function Unclassified({ personId }: { personId: string | null }) {
  const list = useUnclassifiedAttachments();
  const update = useUpdateAttachment();
  const remove = useDeleteAttachment();
  const { openFromDocument } = useLaunch();
  const { toast } = useToast();
  const [selected, setSelected] = useState<Attachment | null>(null);

  if (!list.data || list.data.length === 0) return null;

  return (
    <Section label="A classificar">
      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <ul className="divide-y divide-line">
          {list.data.map((a) => (
            <li key={a.id} className="flex items-center gap-2 pr-3">
              <button
                type="button"
                onClick={() => setSelected(a)}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left transition-colors duration-150 hover:bg-sand">
                <AttachmentIcon attachment={a} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] leading-6 text-ink">{attachmentTitle(a)}</span>
                  <span className="block truncate text-[13px] leading-5 text-ink-soft">
                    {ATTACHMENT_KIND_LABEL[a.kind]} · {formatDayMonth(todaySaoPaulo(new Date(a.created_at)))}
                  </span>
                </span>
              </button>
              <Button variant="secondary" size="sm" onClick={() => openFromDocument(a, personId)}>
                Lançar
              </Button>
            </li>
          ))}
        </ul>
      </div>
      <AttachmentPreview
        attachment={selected}
        onClose={() => setSelected(null)}
        actions={
          selected ? (
            <div className="flex flex-col gap-2">
              <Button
                block
                onClick={() => {
                  const doc = selected;
                  setSelected(null);
                  openFromDocument(doc, personId);
                }}>
                Virar lançamento
              </Button>
              <Button
                variant="secondary"
                block
                loading={update.isPending}
                onClick={() =>
                  update.mutate(
                    { id: selected.id, values: { archived: true } },
                    {
                      onSuccess: () => {
                        setSelected(null);
                        toast('Guardado em Ajustes > Documentos');
                      },
                      onError: () => toast('Não deu para guardar. Tente de novo.'),
                    },
                  )
                }>
                Só guardar, sem lançamento
              </Button>
              <Button
                variant="text"
                className="self-center text-terracotta"
                loading={remove.isPending}
                onClick={() =>
                  remove.mutate(selected, {
                    onSuccess: () => {
                      setSelected(null);
                      toast('Documento excluído');
                    },
                    onError: () => toast('Não deu para excluir. Tente de novo.'),
                  })
                }>
                Excluir
              </Button>
            </div>
          ) : null
        }
      />
    </Section>
  );
}
