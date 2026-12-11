import type { Enums } from '@/types/database';

export const PAYMENT_LABELS: Record<Enums<'payment_method'>, string> = {
  debit: 'Débito',
  pix: 'PIX',
  credit: 'Crédito',
  savings: 'Caixinha',
  cash: 'Dinheiro',
};
