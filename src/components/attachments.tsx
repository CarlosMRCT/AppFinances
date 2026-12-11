import { CameraIcon, FileIcon, FilePdfIcon, ImageIcon } from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { Button, Card, Row, Text, useToast } from '@/components/ui';
import {
  openAttachment,
  useDeleteAttachment,
  useTransactionAttachments,
  useUploadAttachment,
  type Attachment,
} from '@/hooks/use-attachments';
import {
  ATTACHMENT_KIND_LABELS,
  pickAttachment,
  PermissionDeniedError,
  type AttachmentSource,
  type LocalFile,
} from '@/lib/attachments';
import { formatDateBR, splitSaoPauloTimestamp } from '@/lib/month';
import { colors, space } from '@/theme';

/** Escolhe o arquivo e trata cancelamento e permissão negada. Null = nada escolhido. */
export function usePickAttachment() {
  const toast = useToast();
  return async (source: AttachmentSource): Promise<LocalFile | null> => {
    try {
      return await pickAttachment(source);
    } catch (error) {
      toast.show(
        error instanceof PermissionDeniedError
          ? 'Sem acesso à câmera. Libere nas configurações do celular.'
          : 'Não deu para abrir o arquivo',
      );
      return null;
    }
  };
}

/** Câmera, Galeria, Arquivo: três botões lado a lado (Alert do Android só aceita três opções). */
export function AttachSourceButtons({
  onPick,
  busy = false,
}: {
  onPick: (source: AttachmentSource) => void;
  busy?: boolean;
}) {
  return (
    <View style={styles.sources}>
      <Button
        variant="secondary"
        size="small"
        title="Câmera"
        disabled={busy}
        icon={<CameraIcon size={16} color={colors.ink} />}
        onPress={() => onPick('camera')}
        style={styles.source}
      />
      <Button
        variant="secondary"
        size="small"
        title="Galeria"
        disabled={busy}
        icon={<ImageIcon size={16} color={colors.ink} />}
        onPress={() => onPick('gallery')}
        style={styles.source}
      />
      <Button
        variant="secondary"
        size="small"
        title="Arquivo"
        disabled={busy}
        icon={<FileIcon size={16} color={colors.ink} />}
        onPress={() => onPick('file')}
        style={styles.source}
      />
    </View>
  );
}

export function attachmentIcon(mimeType: string | null) {
  return mimeType === 'application/pdf' ? (
    <FilePdfIcon size={20} color={colors.inkSoft} />
  ) : (
    <ImageIcon size={20} color={colors.inkSoft} />
  );
}

export function attachmentSubtitle(attachment: Attachment): string {
  const { date } = splitSaoPauloTimestamp(attachment.created_at);
  return `${ATTACHMENT_KIND_LABELS[attachment.kind]} · ${formatDateBR(date)}`;
}

/** Abre num link temporário; avisa se não der. */
export function useOpenAttachment() {
  const toast = useToast();
  return (attachment: Attachment) => {
    openAttachment(attachment).catch(() => toast.show('Não deu para abrir o arquivo'));
  };
}

export function confirmDeleteAttachment(attachment: Attachment, remove: () => Promise<unknown>, onError: () => void) {
  Alert.alert('Apagar anexo', `Apagar "${attachment.file_name ?? 'arquivo'}"? O arquivo some para os dois.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Apagar', style: 'destructive', onPress: () => remove().catch(onError) },
  ]);
}

/** Anexos de um lançamento já salvo: lista, abrir, apagar (toque longo) e anexar mais. */
export function TransactionAttachments({
  transactionId,
  householdId,
  ownerId,
}: {
  transactionId: string;
  householdId: string;
  ownerId: string;
}) {
  const attachments = useTransactionAttachments(transactionId);
  const upload = useUploadAttachment();
  const remove = useDeleteAttachment();
  const pick = usePickAttachment();
  const open = useOpenAttachment();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const attach = async (source: AttachmentSource) => {
    const file = await pick(source);
    if (!file) return;
    setBusy(true);
    try {
      await upload.mutateAsync({ householdId, ownerId, file, kind: 'receipt', transactionId });
      toast.show('Anexado');
    } catch {
      toast.show('Não deu para enviar o anexo. Confira a conexão.');
    } finally {
      setBusy(false);
    }
  };

  const list = attachments.data ?? [];

  return (
    <View style={styles.group}>
      <Text variant="label" color="inkSoft">
        Anexos
      </Text>
      {attachments.isPending ? (
        <ActivityIndicator color={colors.forest} />
      ) : list.length > 0 ? (
        <Card flush>
          {list.map((a, index) => (
            <Row
              key={a.id}
              last={index === list.length - 1}
              leading={attachmentIcon(a.mime_type)}
              title={a.file_name ?? 'Arquivo'}
              subtitle={attachmentSubtitle(a)}
              onPress={() => open(a)}
              onLongPress={() =>
                confirmDeleteAttachment(a, () => remove.mutateAsync(a), () => toast.show('Não deu para apagar'))
              }
              accessibilityLabel={`Abrir ${a.file_name ?? 'anexo'}. Toque longo para apagar`}
            />
          ))}
        </Card>
      ) : null}
      <AttachSourceButtons onPick={(s) => void attach(s)} busy={busy} />
      {busy ? (
        <Text variant="caption" color="inkSoft">
          Enviando…
        </Text>
      ) : null}
    </View>
  );
}

/** Arquivos escolhidos antes de salvar um lançamento novo: sobem depois do Salvar. */
export function PendingAttachments({
  files,
  onAdd,
  onRemove,
}: {
  files: LocalFile[];
  onAdd: (file: LocalFile) => void;
  onRemove: (index: number) => void;
}) {
  const pick = usePickAttachment();
  return (
    <View style={styles.group}>
      <Text variant="label" color="inkSoft">
        Anexos
      </Text>
      {files.length > 0 ? (
        <Card flush>
          {files.map((f, index) => (
            <Row
              key={`${f.uri}-${index}`}
              last={index === files.length - 1}
              leading={attachmentIcon(f.mimeType)}
              title={f.name}
              subtitle="Sobe ao salvar"
              trailing={<Button variant="text" title="Tirar" onPress={() => onRemove(index)} />}
            />
          ))}
        </Card>
      ) : null}
      <AttachSourceButtons
        onPick={async (source) => {
          const file = await pick(source);
          if (file) onAdd(file);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[2] },
  sources: { flexDirection: 'row', gap: space[2] },
  source: { flex: 1 },
});
