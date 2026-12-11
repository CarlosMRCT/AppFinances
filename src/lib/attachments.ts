import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useToast } from '@/components/ui';

import { useHousehold } from '@/lib/household';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

/**
 * Anexos: fotos e PDFs no bucket privado "attachments" do Supabase Storage.
 * Caminho: household_id/AAAA/MM/arquivo (as policies do bucket exigem esse formato).
 * Anexo sem lançamento e não arquivado aparece em "A classificar".
 */

export const BUCKET = 'attachments';
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_WIDTH = 1600;
const JPEG_QUALITY = 0.7;

export type AttachmentKind = Database['public']['Enums']['attachment_kind'];

export const ATTACHMENT_KIND_LABEL: Record<AttachmentKind, string> = {
  receipt: 'Comprovante',
  invoice: 'Nota fiscal',
  payslip: 'Contracheque',
  bank_statement: 'Extrato',
  card_bill: 'Fatura',
  other: 'Outro',
};

export type Attachment = {
  id: string;
  storage_path: string;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  kind: AttachmentKind;
  archived: boolean;
  transaction_id: string | null;
  created_at: string;
  owner_id: string;
  transactions: { description: string; date: string; amount_cents: number } | null;
};

const SELECT =
  'id, storage_path, file_name, mime_type, size_bytes, kind, archived, transaction_id, created_at, owner_id, transactions(description, date, amount_cents)';

export function isPdf(a: { mime_type: string | null }): boolean {
  return a.mime_type === 'application/pdf';
}

// ---------------------------------------------------------------------------
// Preparar o arquivo
// ---------------------------------------------------------------------------

export type PreparedFile = { blob: Blob; mime: string; ext: string; name: string };

export class AttachmentError extends Error {}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Alguns navegadores não decodificam certos formatos por aqui: tenta pelo <img>.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto: largura máxima 1600 px, JPEG 0.7. Feito no navegador, antes do upload. */
export async function compressImage(file: File): Promise<Blob> {
  const image = await decodeImage(file);
  const scale = Math.min(1, MAX_WIDTH / image.width);
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new AttachmentError('Não deu para preparar a foto.');
  // JPEG não tem transparência: fundo branco no lugar.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  if ('close' in image) image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!blob) throw new AttachmentError('Não deu para preparar a foto.');
  return blob;
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim().slice(0, 150) || 'documento';
}

/** Foto vira JPEG comprimido; PDF vai como está. Outros tipos são recusados. */
export async function prepareFile(file: File): Promise<PreparedFile> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_BYTES) throw new AttachmentError('PDF maior que 10 MB. Envie um arquivo menor.');
    return { blob: file, mime: 'application/pdf', ext: 'pdf', name: file.name || 'documento.pdf' };
  }
  if (file.type.startsWith('image/') || file.type === '') {
    let blob: Blob;
    try {
      blob = await compressImage(file);
    } catch (error) {
      if (error instanceof AttachmentError) throw error;
      throw new AttachmentError('Não deu para abrir essa imagem. Tente uma foto em JPEG ou PNG.');
    }
    if (blob.size > MAX_BYTES) throw new AttachmentError('Foto grande demais mesmo depois de reduzir.');
    return { blob, mime: 'image/jpeg', ext: 'jpg', name: `${baseName(file.name || 'foto')}.jpg` };
  }
  throw new AttachmentError('Só dá para anexar foto ou PDF.');
}

/** Prepara (comprime fotos) e devolve os arquivos prontos; mostra o erro no toast. */
export function usePrepareFiles() {
  const { toast } = useToast();
  const [preparing, setPreparing] = useState(false);
  const prepare = async (files: File[]): Promise<PreparedFile[]> => {
    setPreparing(true);
    const ready: PreparedFile[] = [];
    try {
      for (const file of files) {
        try {
          ready.push(await prepareFile(file));
        } catch (error) {
          toast(error instanceof AttachmentError ? error.message : 'Não deu para abrir o arquivo.');
        }
      }
    } finally {
      setPreparing(false);
    }
    return ready;
  };
  return { prepare, preparing };
}

export function attachmentTitle(a: Pick<Attachment, 'file_name' | 'kind'>): string {
  return a.file_name ?? ATTACHMENT_KIND_LABEL[a.kind];
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

const KEY = 'attachments';

export function useTransactionAttachments(transactionId: string | null | undefined) {
  return useQuery({
    queryKey: [KEY, 'transaction', transactionId],
    enabled: Boolean(transactionId),
    queryFn: async (): Promise<Attachment[]> => {
      const { data, error } = await supabase
        .from('attachments')
        .select(SELECT)
        .eq('transaction_id', transactionId ?? '')
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** "A classificar": sem lançamento e não arquivados. */
export function useUnclassifiedAttachments() {
  return useQuery({
    queryKey: [KEY, 'unclassified'],
    queryFn: async (): Promise<Attachment[]> => {
      const { data, error } = await supabase
        .from('attachments')
        .select(SELECT)
        .is('transaction_id', null)
        .eq('archived', false)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

/** Todos os documentos da casa, do mais novo para o mais antigo. */
export function useAllAttachments() {
  return useQuery({
    queryKey: [KEY, 'all'],
    queryFn: async (): Promise<Attachment[]> => {
      const { data, error } = await supabase
        .from('attachments')
        .select(SELECT)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return data;
    },
  });
}

/** URL assinada (10 min) para ver o arquivo privado. */
export function useSignedUrl(path: string | null) {
  return useQuery({
    queryKey: [KEY, 'signed', path],
    enabled: Boolean(path),
    staleTime: 8 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path ?? '', 600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

/** Mês do documento, pelo caminho (household/AAAA/MM/arquivo): "2026-12". */
export function attachmentMonth(a: Pick<Attachment, 'storage_path'>): string {
  const [, year = '', month = ''] = a.storage_path.split('/');
  return `${year}-${month}`;
}

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

function useInvalidateAttachments() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: [KEY] });
}

export type UploadArgs = {
  file: PreparedFile;
  /** YYYY-MM do documento (data do lançamento ou hoje). */
  month: string;
  transactionId?: string | null;
  kind?: AttachmentKind;
};

export function useUploadAttachment() {
  const { householdId } = useHousehold();
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: async ({ file, month, transactionId = null, kind = 'other' }: UploadArgs) => {
      if (!householdId) throw new AttachmentError('Sua conta ainda não está ligada a uma casa.');
      const [year, mm] = month.split('-');
      const path = `${householdId}/${year}/${mm}/${crypto.randomUUID()}.${file.ext}`;
      const upload = await supabase.storage.from(BUCKET).upload(path, file.blob, { contentType: file.mime });
      if (upload.error) throw upload.error;
      const { error } = await supabase.from('attachments').insert({
        storage_path: path,
        file_name: file.name.slice(0, 200),
        mime_type: file.mime,
        size_bytes: file.blob.size,
        kind,
        transaction_id: transactionId,
      });
      if (error) {
        // Sem a linha, o arquivo ficaria perdido no bucket.
        await supabase.storage.from(BUCKET).remove([path]);
        throw error;
      }
    },
    onSuccess: invalidate,
  });
}

export function useUpdateAttachment() {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: { transaction_id?: string | null; archived?: boolean; kind?: AttachmentKind };
    }) => {
      const { error } = await supabase.from('attachments').update(values).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Apaga o arquivo do Storage e a linha. */
export function useDeleteAttachment() {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: async (a: Pick<Attachment, 'id' | 'storage_path'>) => {
      const removed = await supabase.storage.from(BUCKET).remove([a.storage_path]);
      if (removed.error) throw removed.error;
      const { error } = await supabase.from('attachments').delete().eq('id', a.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
