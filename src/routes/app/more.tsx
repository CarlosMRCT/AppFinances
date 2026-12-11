import { Link } from 'react-router';

import { Page } from '@/components/page';
import { MORE_ITEMS } from '@/routes/app/more-items';


export default function MorePage() {
  return (
    <Page title="Mais">
      <ul className="flex flex-col gap-2 p-4">
        {[...MORE_ITEMS, { path: 'configuracoes', label: 'Configurações' }].map((item) => (
          <li key={item.path}>
            <Link
              to={`/mais/${item.path}`}
              className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-4 active:opacity-70">
              <span>{item.label}</span>
              <svg viewBox="0 0 24 24" className="size-5 text-muted" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
