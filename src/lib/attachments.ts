import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { Enums } from '@/types/database';

/**
 * Anexos: escolher (câmera, galeria ou arquivo), comprimir foto e montar o caminho no Storage.
 * Caminho: household_id/AAAA/MM/arquivo (a policy do bucket confere a casa pelo 1º segmento).
 */

export type AttachmentKind = Enums<'attachment_kind'>;
export type AttachmentSource = 'camera' | 'gallery' | 'file';

/** Arquivo escolhido no aparelho, ainda não enviado. */
export type LocalFile = {
  uri: string;
  name: string;
  mimeType: string;
  /** Largura da foto, quando o seletor informa (evita abrir a imagem duas vezes). */
  width?: number;
};

export const ATTACHMENT_KIND_LABELS: Record<AttachmentKind, string> = {
  receipt: 'Comprovante',
  invoice: 'Nota',
  payslip: 'Contracheque',
  bank_statement: 'Extrato',
  card_bill: 'Fatura',
  other: 'Outro',
};

/** Tipos oferecidos ao guardar um documento avulso. */
export const DOCUMENT_KINDS: AttachmentKind[] = ['invoice', 'payslip', 'receipt', 'other'];

export const MAX_PHOTO_WIDTH = 1600;
export const PHOTO_QUALITY = 0.7;

export class PermissionDeniedError extends Error {}

function extensionOf(name: string): string {
  const match = /\.([a-z0-9]{1,5})$/i.exec(name);
  return match ? match[1].toLowerCase() : '';
}

function mimeFromName(name: string): string {
  const ext = extensionOf(name);
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  return 'application/octet-stream';
}

/** Abre câmera, galeria ou arquivos. Null se a pessoa cancelar. */
export async function pickAttachment(source: AttachmentSource): Promise<LocalFile | null> {
  if (source === 'file') {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return null;
    const asset = result.assets[0];
    return { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? mimeFromName(asset.name) };
  }

  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new PermissionDeniedError('camera');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const name = asset.fileName ?? `foto.${extensionOf(asset.uri) || 'jpg'}`;
  return { uri: asset.uri, name, mimeType: asset.mimeType ?? mimeFromName(name), width: asset.width || undefined };
}

/** Foto vira JPEG com no máximo 1600 px de largura, qualidade 0,7. PDF passa direto. */
export async function prepareForUpload(file: LocalFile): Promise<LocalFile> {
  if (!file.mimeType.startsWith('image/')) return file;

  const original = await ImageManipulator.manipulate(file.uri).renderAsync();
  const width = file.width ?? original.width;
  const ref =
    width > MAX_PHOTO_WIDTH
      ? await ImageManipulator.manipulate(original).resize({ width: MAX_PHOTO_WIDTH }).renderAsync()
      : original;
  const saved = await ref.saveAsync({ compress: PHOTO_QUALITY, format: SaveFormat.JPEG });
  const base = file.name.replace(/\.[a-z0-9]{1,5}$/i, '') || 'foto';
  return { uri: saved.uri, name: `${base}.jpg`, mimeType: 'image/jpeg', width: saved.width };
}

/** Lê o arquivo local para enviar ao Storage. */
export async function readFileBytes(uri: string): Promise<{ bytes: ArrayBuffer; size: number }> {
  const file = new File(uri);
  const bytes = await file.arrayBuffer();
  return { bytes, size: bytes.byteLength };
}

/** Lê um arquivo de texto (CSV, OFX). */
export async function readFileText(uri: string): Promise<string> {
  return new File(uri).text();
}

/** Nome seguro para o caminho: sem acento, espaço ou barra. */
function slug(name: string): string {
  const ext = extensionOf(name);
  const base = name
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .toLowerCase();
  return `${base || 'arquivo'}${ext ? `.${ext}` : ''}`;
}

/** household_id/AAAA/MM/<aleatório>-nome.ext, com a data de hoje em São Paulo. */
export function storagePath(householdId: string, today: string, fileName: string): string {
  const [year, month] = today.split('-');
  const random = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${householdId}/${year}/${month}/${random}-${slug(fileName)}`;
}

/** Escolhe o arquivo de extrato (CSV ou OFX) e devolve o texto. Null se cancelar. */
export async function pickStatementFile(): Promise<{ name: string; text: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // OFX não tem MIME padrão: cada aparelho informa um. Aceita tudo e o parser decide.
    type: '*/*',
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return { name: asset.name, text: await readFileText(asset.uri) };
}
