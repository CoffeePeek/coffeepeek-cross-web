import { Link } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { useUser } from '../contexts/UserContext';
import { dark, light } from '../design-system/tokens';
import { usePageTitle } from '../hooks/usePageTitle';
import { NEWSLETTER_PREFERENCES_PATH } from '../constants/legalRoutes';
import NewsletterPreferences from '../components/NewsletterPreferences';

export default function NewsletterSettingsPage() {
  usePageTitle('Новости CoffeePeek по почте', { noindex: true });
  const { theme } = useTheme();
  const colors = theme === 'dark' ? dark : light;
  const { user, isLoading } = useUser();

  return (
    <main className="min-h-screen px-5 py-8 sm:px-8 sm:py-12" style={{ background: colors.background, color: colors.textPrimary }}>
      <div className="mx-auto max-w-[680px]">
        <Link to="/privacy" className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">Конфиденциальность</Link>
        <h1 className="mb-4 mt-4 text-3xl font-extrabold">Управление рассылкой</h1>
        {isLoading ? <p role="status">Проверяем вход…</p> : user ? <NewsletterPreferences /> : (
          <section className="rounded-3xl border p-5 sm:p-8" style={{ background: colors.surface, borderColor: colors.border }}>
            <p className="leading-relaxed">Войдите в CoffeePeek, чтобы проверить или изменить подписку на письма с новостями и подборками.</p>
            <Link to="/login" state={{ from: { pathname: NEWSLETTER_PREFERENCES_PATH } }}
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-yellow-500 px-5 py-3 text-center font-bold text-stone-900 hover:bg-yellow-400">
              Войти в CoffeePeek
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
