import { useState } from 'react';

import { AttachmentIcon, AttachmentPreview } from '@/components/attachments';
import { Button, Chip, EmptyState, Row, RowList, Text, useToast } from '@/components/ui';
import {
  ATTACHMENT_KIND_LABEL,
  attachmentMonth,
  attachmentTitle,
  useAllAttachments,
  useDeleteAttachment,
  type Attachment,
  type AttachmentKind,
} from '@/lib/attachments';
import { formatDayMonth, formatMonth, todaySaoPaulo } from '@/lib/month';
import { useLaunch } from '@/providers/launch-provider';

function groupByMonth(list: Attachment[]): { month: string; items: Attachment[] }[] {
  const groups = new Map<string, Attachment[]>();
  for (const a of list) {
    const month = attachmentMonth(a);
    groups.set(month, [...(groups.get(month) ?? []), a]);
  }
  return [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, items]) => ({ month, items }));
}

function subtitle(a: Attachment): string {
  const where = a.transactions
    ? a.transactions.description
    : a.archived
      ? 'Só guardado'
      : 'A classificar';
  return `${ATTACHMENT_KIND_LABEL[a.kind]} · ${where}`;
}

/** Ajustes > Documentos: tudo o que foi anexado, por mês e tipo, com prévia. */
export function DocumentsSettingsScreen() {
  const all = useAllAttachments();
  const remove = useDeleteAttachment();
  const { openFromDocument } = useLaunch();
  const { toast } = useToast();
  const [kind, setKind] = useState<AttachmentKind | null>(null);
  const [selected, setSelected] = useState<Attachment | null>(null);
  const [confirming, setConfirming] = useState(false);

  const kinds = [...new Set((all.data ?? []).map((a) => a.kind))];
  const filtered = (all.data ?? []).filter((a) => kind === null || a.kind === kind);

  const close = () => {
    setSelected(null);
    setConfirming(false);
  };

  let content;
  if (all.isPending) content = <Text tone="soft">Carregando…</Text>;
  else if (all.isError)
    content = (
      <EmptyState
        action={
          <Button variant="secondary" size="sm" onClick={() => void all.refetch()}>
            Tentar de novo
          </Button>
        }>
        Não deu para carregar os documentos.
      </EmptyState>
    );
  else if ((all.data?.length ?? 0) === 0)
    content = (
      <EmptyState>
        Nenhum documento guardado. Anexe notas e comprovantes no Lançar, ou guarde um contracheque pela aba Importar.
      </EmptyState>
    );
  else
    content = (
      <div className="flex flex-col gap-6">
        {kinds.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filtrar por tipo">
            <Chip selected={kind === null} onClick={() => setKind(null)}>
              Todos
            </Chip>
            {kinds.map((k) => (
              <Chip key={k} selected={kind === k} onClick={() => setKind(k)}>
                {ATTACHMENT_KIND_LABEL[k]}
              </Chip>
            ))}
          </div>
        ) : null}
        {groupByMonth(filtered).map((group) => (
          <section key={group.month} className="flex flex-col gap-2">
            <h2 className="px-1 text-[13px] leading-5 font-medium text-ink-soft">{formatMonth(group.month)}</h2>
            <RowList>
              {group.items.map((a) => (
                <Row
                  key={a.id}
                  leading={<AttachmentIcon attachment={a} />}
                  title={attachmentTitle(a)}
                  subtitle={subtitle(a)}
                  trailingCaption={formatDayMonth(todaySaoPaulo(new Date(a.created_at)))}
                  onClick={() => setSelected(a)}
                />
              ))}
            </RowList>
          </section>
        ))}
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <Text variant="title">Documentos</Text>
      {content}
      <AttachmentPreview
        attachment={selected}
        onClose={close}
        actions={
          selected ? (
            <div className="flex flex-col gap-2">
              {!selected.transaction_id ? (
                <Button
                  block
                  onClick={() => {
                    const doc = selected;
                    close();
                    openFromDocument(doc);
                  }}>
                  Virar lançamento
                </Button>
              ) : null}
              {confirming ? (
                <div className="flex flex-col gap-2 rounded-card bg-sand p-3">
                  <Text>Excluir este documento? Não dá para desfazer.</Text>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1 border-terracotta text-terracotta"
                      loading={remove.isPending}
                      onClick={() =>
                        remove.mutate(selected, {
                          onSuccess: () => {
                            close();
                            toast('Documento excluído');
                          },
                          onError: () => toast('Não deu para excluir. Tente de novo.'),
                        })
                      }>
                      Excluir
                    </Button>
                    <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>
                      Manter
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="text" className="self-center text-terracotta" onClick={() => setConfirming(true)}>
                  Excluir documento
                </Button>
              )}
            </div>
          ) : null
        }
      />
    </div>
  );
}
