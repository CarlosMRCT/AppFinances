import { CameraIcon, FilePdfIcon, ImageIcon, PaperclipIcon } from '@phosphor-icons/react';
import { useRef, useState, type ReactNode } from 'react';

import { Button, Row, RowList, Sheet, Text, useToast } from '@/components/ui';
import {
  ATTACHMENT_KIND_LABEL,
  attachmentTitle,
  isPdf,
  useDeleteAttachment,
  usePrepareFiles,
  useSignedUrl,
  useTransactionAttachments,
  useUploadAttachment,
  type Attachment,
  type PreparedFile,
} from '@/lib/attachments';
import { formatDayMonth, todaySaoPaulo } from '@/lib/month';

const ACCEPT = 'image/*,application/pdf';

/**
 * Dois botões: "Tirar foto" abre a câmera traseira no celular (capture="environment");
 * "Anexar arquivo" abre câmera, galeria ou arquivos, conforme o aparelho.
 */
export function AttachmentPicker({
  onFiles,
  disabled,
  fileLabel = 'Anexar arquivo',
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  fileLabel?: string;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const handle = (input: HTMLInputElement | null) => {
    const files = input?.files ? [...input.files] : [];
    if (input) input.value = '';
    if (files.length > 0) onFiles(files);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        icon={<CameraIcon size={18} aria-hidden />}
        onClick={() => cameraRef.current?.click()}>
        Tirar foto
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        icon={<PaperclipIcon size={18} aria-hidden />}
        onClick={() => fileRef.current?.click()}>
        {fileLabel}
      </Button>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => handle(e.currentTarget)}
      />
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => handle(e.currentTarget)}
      />
    </div>
  );
}

export function AttachmentIcon({ attachment }: { attachment: { mime_type: string | null } }) {
  return isPdf(attachment) ? (
    <FilePdfIcon size={22} className="shrink-0 text-ink-soft" aria-hidden />
  ) : (
    <ImageIcon size={22} className="shrink-0 text-ink-soft" aria-hidden />
  );
}

/** Prévia: imagem na tela; PDF embutido (desktop) e sempre com link para abrir. */
export function AttachmentPreview({
  attachment,
  onClose,
  actions,
}: {
  attachment: Attachment | null;
  onClose: () => void;
  actions?: ReactNode;
}) {
  return (
    <Sheet
      open={attachment !== null}
      onOpenChange={(open) => !open && onClose()}
      title={attachment ? ATTACHMENT_KIND_LABEL[attachment.kind] : 'Documento'}>
      {attachment ? <PreviewBody attachment={attachment} actions={actions} /> : null}
    </Sheet>
  );
}

function PreviewBody({ attachment, actions }: { attachment: Attachment; actions?: ReactNode }) {
  const url = useSignedUrl(attachment.storage_path);
  const pdf = isPdf(attachment);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Text className="break-all">{attachmentTitle(attachment)}</Text>
        <Text variant="caption">
          {attachment.transactions
            ? `Anexo de “${attachment.transactions.description}” · ${formatDayMonth(attachment.transactions.date)}`
            : attachment.archived
              ? 'Guardado, sem lançamento'
              : 'A classificar'}
        </Text>
      </div>
      {url.isPending ? (
        <Text tone="soft">Carregando…</Text>
      ) : url.isError ? (
        <Text tone="terracotta">Não deu para abrir o arquivo. Tente de novo.</Text>
      ) : pdf ? (
        <>
          <iframe
            src={url.data}
            title={attachmentTitle(attachment)}
            className="hidden h-[60dvh] w-full rounded-field border border-line sm:block"
          />
          <a
            href={url.data}
            target="_blank"
            rel="noreferrer"
            className="text-[15px] text-forest underline underline-offset-4">
            Abrir PDF
          </a>
        </>
      ) : (
        <a href={url.data} target="_blank" rel="noreferrer">
          <img
            src={url.data}
            alt={attachmentTitle(attachment)}
            className="max-h-[60dvh] w-full rounded-field border border-line bg-sand object-contain"
          />
        </a>
      )}
      {actions}
    </div>
  );
}

/**
 * Anexos de um lançamento já salvo (detalhe e edição): lista, prévia,
 * remover e anexar mais. O upload é imediato.
 */
export function TransactionAttachments({ transactionId, date }: { transactionId: string; date: string }) {
  const list = useTransactionAttachments(transactionId);
  const upload = useUploadAttachment();
  const remove = useDeleteAttachment();
  const { prepare, preparing } = usePrepareFiles();
  const { toast } = useToast();
  const [selected, setSelected] = useState<Attachment | null>(null);

  const add = async (files: File[]) => {
    const ready = await prepare(files);
    for (const file of ready) {
      try {
        await upload.mutateAsync({ file, month: (date || todaySaoPaulo()).slice(0, 7), transactionId, kind: 'receipt' });
      } catch (error) {
        console.error(error);
        toast('Não deu para enviar o anexo. Tente de novo.');
        return;
      }
    }
    if (ready.length > 0) toast(ready.length === 1 ? 'Anexado' : `${ready.length} anexos enviados`);
  };

  const busy = preparing || upload.isPending;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[14px] leading-5 font-medium text-ink">Anexos</span>
      {(list.data?.length ?? 0) > 0 ? (
        <RowList>
          {list.data?.map((a) => (
            <Row
              key={a.id}
              leading={<AttachmentIcon attachment={a} />}
              title={attachmentTitle(a)}
              subtitle={ATTACHMENT_KIND_LABEL[a.kind]}
              onClick={() => setSelected(a)}
            />
          ))}
        </RowList>
      ) : null}
      <AttachmentPicker onFiles={(files) => void add(files)} disabled={busy} />
      {busy ? <Text variant="caption">Enviando…</Text> : null}
      <AttachmentPreview
        attachment={selected}
        onClose={() => setSelected(null)}
        actions={
          selected ? (
            <Button
              variant="text"
              className="self-center text-terracotta"
              loading={remove.isPending}
              onClick={() => {
                remove.mutate(selected, {
                  onSuccess: () => {
                    setSelected(null);
                    toast('Anexo removido');
                  },
                  onError: () => toast('Não deu para remover. Tente de novo.'),
                });
              }}>
              Remover anexo
            </Button>
          ) : null
        }
      />
    </div>
  );
}

/** Arquivos escolhidos no Lançar novo, antes de o lançamento existir. */
export function StagedAttachments({
  files,
  onChange,
}: {
  files: PreparedFile[];
  onChange: (files: PreparedFile[]) => void;
}) {
  const { prepare, preparing } = usePrepareFiles();
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[14px] leading-5 font-medium text-ink">Anexos</span>
      {files.length > 0 ? (
        <RowList>
          {files.map((f, index) => (
            <Row
              key={`${f.name}-${index}`}
              leading={<AttachmentIcon attachment={{ mime_type: f.mime }} />}
              title={f.name}
              subtitle={`${Math.max(1, Math.round(f.blob.size / 1024))} KB`}
              trailing={
                <button
                  type="button"
                  className="text-[14px] text-terracotta hover:underline"
                  onClick={() => onChange(files.filter((_, i) => i !== index))}>
                  Tirar
                </button>
              }
            />
          ))}
        </RowList>
      ) : null}
      <AttachmentPicker
        disabled={preparing}
        onFiles={(picked) => void prepare(picked).then((ready) => onChange([...files, ...ready]))}
      />
      {preparing ? <Text variant="caption">Preparando…</Text> : null}
    </div>
  );
}
