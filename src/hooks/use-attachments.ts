import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';

import {
  prepareForUpload,
  readFileBytes,
  storagePath,
  type AttachmentKind,
  type LocalFile,
} from '@/lib/attachments';
import { todaySaoPaulo } from '@/lib/month';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';

/**
 * Anexos no Storage (bucket privado "attachments") + linha em attachments.
 * Sem lançamento e não arquivado = "A classificar" (topo da aba Importar).
 */

const BUCKET = 'attachments';

export type Attachment = Tables<'attachments'>;
export type AttachmentWithTransaction = Attachment & {
  transaction: { description: string; date: string } | null;
};

export const attachmentKeys = {
  all: ['attachments'] as const,
  unclassified: ['attachments', 'unclassified'] as const,
  list: ['attachments', 'list'] as const,
  transaction: (id: string) => ['attachments', 'transaction', id] as const,
};

export function useUnclassifiedAttachments() {
  return useQuery({
    queryKey: attachmentKeys.unclassified,
    queryFn: async (): Promise<Attachment[]> => {
      const { data, error } = await supabase
        .from('attachments')
        .select('*')
        .is('transaction_id', null)
        .eq('archived', false)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

/** Todos os documentos da casa, do mais recente para o mais antigo (Ajustes > Documentos). */
export function useAllAttachments() {
  return useQuery({
    queryKey: attachmentKeys.list,
    queryFn: async (): Promise<AttachmentWithTransaction[]> => {
      const { data, error } = await supabase
        .from('attachments')
        .select('*, transaction:transactions(description, date)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as AttachmentWithTransaction[];
    },
  });
}

export function useTransactionAttachments(transactionId: string | null) {
  return useQuery({
    queryKey: attachmentKeys.transaction(transactionId ?? ''),
    enabled: !!transactionId,
    queryFn: async (): Promise<Attachment[]> => {
      const { data, error } = await supabase
        .from('attachments')
        .select('*')
        .eq('transaction_id', transactionId!)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export type UploadInput = {
  householdId: string;
  ownerId: string;
  file: LocalFile;
  kind: AttachmentKind;
  transactionId?: string | null;
};

/** Comprime (se for foto), envia ao Storage e grava a linha. Se a linha falhar, apaga o arquivo. */
export async function uploadAttachment(input: UploadInput): Promise<Attachment> {
  const file = await prepareForUpload(input.file);
  const { bytes, size } = await readFileBytes(file.uri);
  const path = storagePath(input.householdId, todaySaoPaulo(), file.name);

  const upload = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: file.mimeType, upsert: false });
  if (upload.error) throw upload.error;

  const { data, error } = await supabase
    .from('attachments')
    .insert({
      household_id: input.householdId,
      owner_id: input.ownerId,
      transaction_id: input.transactionId ?? null,
      kind: input.kind,
      storage_path: path,
      mime_type: file.mimeType,
      size_bytes: size,
      file_name: file.name.slice(0, 200),
    })
    .select('*')
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
  return data;
}

function useInvalidateAttachments() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: attachmentKeys.all });
}

export function useUploadAttachment() {
  const invalidate = useInvalidateAttachments();
  return useMutation({ mutationFn: uploadAttachment, onSuccess: invalidate });
}

/** Liga um documento a um lançamento (sai de "A classificar"). */
export async function linkAttachment(attachmentId: string, transactionId: string): Promise<void> {
  const { error } = await supabase.from('attachments').update({ transaction_id: transactionId }).eq('id', attachmentId);
  if (error) throw error;
}

export function useArchiveAttachment() {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase.from('attachments').update({ archived }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Apaga a linha e o arquivo. */
export function useDeleteAttachment() {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: async (attachment: Attachment) => {
      const { error } = await supabase.from('attachments').delete().eq('id', attachment.id);
      if (error) throw error;
      await supabase.storage.from(BUCKET).remove([attachment.storage_path]);
    },
    onSuccess: invalidate,
  });
}

/** Abre o arquivo num link temporário (5 minutos). */
export async function openAttachment(attachment: Attachment): Promise<void> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(attachment.storage_path, 300);
  if (error) throw error;
  await WebBrowser.openBrowserAsync(data.signedUrl);
}
