/**
 * Dinheiro sempre em centavos (integer). Nada de float em cálculo.
 */

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Formata centavos em pt-BR: 123456 -> "R$ 1.234,56"; -500 -> "-R$ 5,00". */
export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new Error(`formatBRL espera centavos inteiros, recebeu ${cents}`);
  }
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100).toString();
  const centavos = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '-' : ''}R$ ${groupThousands(reais)},${centavos}`;
}

/**
 * Converte texto digitado em centavos. Retorna null se não for um valor válido.
 * Aceita: "1.234,56", "1234,5", "R$ 12", "-3,00", "12.50" (ponto com 1 ou 2 casas no fim = decimal).
 * Em pt-BR o ponto é separador de milhar: "1.234" = 1234 reais.
 */
export function parseBRL(text: string): number | null {
  let s = text.trim().replace(/R\$/gi, '').replace(/\s/g, '');
  if (s === '') return null;

  let negative = false;
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }

  let intPart: string;
  let decPart = '';
  if (s.includes(',')) {
    const parts = s.split(',');
    const [int = '', dec = ''] = parts;
    if (parts.length !== 2) return null;
    intPart = int.replace(/\./g, '');
    decPart = dec;
  } else {
    const dots = s.split('.');
    const [first = '', last = ''] = dots;
    if (dots.length === 2 && last.length >= 1 && last.length <= 2) {
      intPart = first;
      decPart = last;
    } else {
      intPart = dots.join('');
    }
  }

  if (intPart === '') intPart = '0';
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(decPart)) return null;

  const cents = Number(intPart) * 100 + Number(decPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}
