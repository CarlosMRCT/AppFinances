/**
 * Normalização usada em toda a importação: minúsculas, sem acento, espaços simples.
 * As palavras de match_keywords das categorias são gravadas já assim.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chave para comparar descrições de lançamentos: sem prefixos do banco
 * ("Compra no débito - ", "Transferência enviada pelo Pix - "), sem pontuação
 * e com a parcela no formato "n/N". "Shein - Parcela 2/4" e "Shein 2/4" ficam iguais.
 */
export function descriptionKey(text: string): string {
  return normalizeText(text)
    .replace(/\s*[-–·]?\s*parcela\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/, ' $1/$2')
    .replace(/[^a-z0-9/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
