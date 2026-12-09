import { isSuperadmin, requireSession } from '@/lib/session';

// Second gate after proxy.js: checks the role and whether the session was revoked (docs/design.md §5.1).
export default async function AdminFotosLayout({ children }) {
  await requireSession(isSuperadmin, '/admin-fotos');
  return children;
}
