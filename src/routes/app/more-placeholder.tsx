import { Page } from '@/components/page';
import { Placeholder } from '@/components/placeholder';

export default function MorePlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <Page title={title} backTo="/mais">
      <Placeholder title={title} description={description} />
    </Page>
  );
}
