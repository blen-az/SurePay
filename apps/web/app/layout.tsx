import type { Metadata } from 'next';
import { copy } from '@nps/shared';
import './styles.css';

export const metadata: Metadata = {
  title: copy.product,
  description: 'Request help paying international education fees from Ethiopia.',
};
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
