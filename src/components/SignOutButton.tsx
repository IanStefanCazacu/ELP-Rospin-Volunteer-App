import type { ServerT } from '../i18n/server.ts';

/** POSTs to worker B's sign-out route handler (full-page form submission). */
export function SignOutButton({ t }: { t: ServerT }) {
  return (
    <form action="/api/auth/signout" method="post">
      <button type="submit">{t('common.signOut')}</button>
    </form>
  );
}
