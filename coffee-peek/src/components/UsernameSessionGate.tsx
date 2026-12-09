import { lazy, Suspense, type ReactNode } from 'react';
import { useUser } from '../contexts/UserContext';
import { useTheme } from '../contexts/ThemeContext';
import { brand, dark, light } from '../design-system/tokens';
import WobbleRing from './WobbleRing';

const UsernameSelectionPage = lazy(() => import('../pages/UsernameSelectionPage'));

/** Keep the URL/location state untouched; routed effects resume once only after Ready. */
export default function UsernameSessionGate({ children }: { children: ReactNode }) {
  const { usernameSession: state, selectUsername, retrySession, logout } = useUser();
  const { theme } = useTheme();
  const colors = theme === 'dark' ? dark : light;
  if (state.status === 'ready' || state.status === 'guest') return children;
  if (state.status === 'required') {
    return (
      <Suspense fallback={<main className="flex min-h-[100dvh] items-center justify-center" style={{ background: colors.background }}><WobbleRing size={48} /></main>}>
        <UsernameSelectionPage key={state.accountId} initialUsername={state.profile.userName} submitting={state.submitting} error={state.error} onSubmit={selectUsername} onLogout={() => { void logout(); }} />
      </Suspense>
    );
  }
  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-5" style={{ background: colors.background, color: colors.textPrimary }}>
      <section className="w-full max-w-[420px] text-center" aria-busy={state.status === 'checking'}>
        {state.status === 'checking' ? <div role="status"><WobbleRing size={48} /><p className="mt-5 text-sm">Проверяем профиль…</p></div> : <>
          <h1 className="text-2xl font-bold">Не удалось завершить вход</h1>
          <p role="alert" className="mt-4 text-sm leading-relaxed" style={{ color: colors.textSecondary }}>{state.error.message}</p>
          <button type="button" onClick={retrySession} className="mt-6 min-h-12 w-full rounded-full font-bold focus-visible:outline focus-visible:outline-offset-4" style={{ background: brand.primary, color: colors.textOnPrimary }}>Повторить проверку</button>
        </>}
        <button type="button" onClick={() => { void logout(); }} className="mt-4 min-h-11 rounded-full px-5 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-offset-2" style={{ color: colors.textSecondary }}>Выйти из аккаунта</button>
      </section>
    </main>
  );
}
