import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  attachmentIcon,
  attachmentSubtitle,
  confirmDeleteAttachment,
  useOpenAttachment,
} from '@/components/attachments';
import { Card, Chip, EmptyState, Row, Screen, Section, Text, useToast } from '@/components/ui';
import { useAllAttachments, useDeleteAttachment, type AttachmentWithTransaction } from '@/hooks/use-attachments';
import { ATTACHMENT_KIND_LABELS, type AttachmentKind } from '@/lib/attachments';
import { formatMonth, splitSaoPauloTimestamp } from '@/lib/month';
import { colors, space } from '@/theme';

type Filter = 'all' | AttachmentKind;

/** Ajustes > Documentos: tudo o que foi anexado, por mês (de envio) e tipo. */
export default function DocumentsScreen() {
  const list = useAllAttachments();
  const remove = useDeleteAttachment();
  const open = useOpenAttachment();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');

  const all = list.data ?? [];
  const kinds = (Object.keys(ATTACHMENT_KIND_LABELS) as AttachmentKind[]).filter((k) => all.some((a) => a.kind === k));
  const visible = filter === 'all' ? all : all.filter((a) => a.kind === filter);

  // Já vem do mais recente para o mais antigo: agrupa mantendo a ordem.
  const months: { month: string; items: AttachmentWithTransaction[] }[] = [];
  for (const a of visible) {
    const month = splitSaoPauloTimestamp(a.created_at).date.slice(0, 7);
    const group = months[months.length - 1];
    if (group && group.month === month) group.items.push(a);
    else months.push({ month, items: [a] });
  }

  const status = (a: AttachmentWithTransaction) =>
    a.transaction ? `Lançamento: ${a.transaction.description}` : a.archived ? 'Guardado' : 'A classificar';

  return (
    <Screen>
      {list.isPending ? (
        <ActivityIndicator color={colors.forest} style={styles.loading} />
      ) : list.isError ? (
        <EmptyState actionLabel="Tentar de novo" onAction={() => void list.refetch()}>
          Não deu para carregar os documentos.
        </EmptyState>
      ) : all.length === 0 ? (
        <EmptyState>
          Nenhum documento ainda. Notas, contracheques e comprovantes anexados nos lançamentos ou em Importar aparecem aqui.
        </EmptyState>
      ) : (
        <>
          {kinds.length > 1 ? (
            <View style={styles.chips}>
              <Chip label="Todos" selected={filter === 'all'} onPress={() => setFilter('all')} />
              {kinds.map((k) => (
                <Chip key={k} label={ATTACHMENT_KIND_LABELS[k]} selected={filter === k} onPress={() => setFilter(k)} />
              ))}
            </View>
          ) : null}
          {months.map((group) => (
            <Section key={group.month} title={formatMonth(group.month)}>
              <Card flush>
                {group.items.map((a, index) => (
                  <Row
                    key={a.id}
                    last={index === group.items.length - 1}
                    leading={attachmentIcon(a.mime_type)}
                    title={a.file_name ?? 'Arquivo'}
                    subtitle={`${attachmentSubtitle(a)} · ${status(a)}`}
                    onPress={() => open(a)}
                    onLongPress={() =>
                      confirmDeleteAttachment(a, () => remove.mutateAsync(a), () => toast.show('Não deu para apagar'))
                    }
                    accessibilityLabel={`${a.file_name ?? 'Arquivo'}. Abrir. Toque longo para apagar`}
                  />
                ))}
              </Card>
            </Section>
          ))}
          <Text variant="caption" color="inkSoft">
            Toque para abrir. Toque longo para apagar.
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space[6] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
