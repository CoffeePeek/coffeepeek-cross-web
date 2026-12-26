import { Link } from 'react-router-dom';
import { useUser } from '../contexts/UserContext';
import { dark as colors } from '../design-system/tokens';
import { usePageTitle } from '../hooks/usePageTitle';
import { NEWSLETTER_PREFERENCES_PATH } from '../constants/legalRoutes';
import Header from '../components/Header';
import NewsletterPreferences from '../components/NewsletterPreferences';

export default function NewsletterSettingsPage() {
  usePageTitle('Новости coffeepeek по почте', { noindex: true });
  const { user, isLoading } = useUser();

  return (
    <div className="min-h-screen" style={{ background: colors.background, color: colors.text }}><Header /><main id="main-content" className="px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-[680px]">
        <Link to="/privacy" className="inline-flex min-h-11 items-center text-callout font-bold underline underline-offset-4">Конфиденциальность</Link>
        <h1 className="site-title mb-6 mt-4 !text-[clamp(32px,6vw,52px)]">Управление рассылкой.</h1>
        {isLoading ? <p role="status">Проверяем вход…</p> : user ? <NewsletterPreferences /> : (
          <section className="rounded-card border p-5 sm:p-8" style={{ background: colors.surface, borderColor: colors.border }}>
            <p className="leading-relaxed">Войдите в coffeepeek, чтобы проверить или изменить подписку на письма с новостями и подборками.</p>
            <Link to="/login" state={{ from: { pathname: NEWSLETTER_PREFERENCES_PATH } }}
              className="site-button mt-6">
              Войти в coffeepeek
            </Link>
          </section>
        )}
      </div>
    </main></div>
  );
}
