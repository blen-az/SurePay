import { headers } from 'next/headers';
import Portal from './portal';

export default async function Page() {
  const hostname = (await headers()).get('host')?.split(':')[0].toLowerCase() ?? '';
  const adminPortal = hostname.startsWith('admin.') || hostname === 'surepay-education-admin.vercel.app';
  return <Portal adminPortal={adminPortal} />;
}
