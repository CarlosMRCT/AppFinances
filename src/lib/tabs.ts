import { CouchIcon, CreditCardIcon, FileArrowUpIcon, HouseIcon, type Icon } from '@phosphor-icons/react';

/** As abas do app: barra de baixo no celular, barra lateral no desktop. */
export const TABS: { to: string; label: string; icon: Icon }[] = [
  { to: '/', label: 'Início', icon: HouseIcon },
  { to: '/cartao', label: 'Cartão', icon: CreditCardIcon },
  { to: '/importar', label: 'Importar', icon: FileArrowUpIcon },
  { to: '/morar-juntos', label: 'Morar juntos', icon: CouchIcon },
];
