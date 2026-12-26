import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { deleteUser } from '../api/auth';
import { useUser } from '../contexts/UserContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { dark as colors } from '../design-system/tokens';
import { LEGAL } from '../constants/legal';
import { getErrorMessage } from '../utils/errorHandler';
import Header from '../components/Header';
import WobbleRing from '../components/WobbleRing';

const DeleteAccountRequest: React.FC = () => {
  const { user } = useUser();
  const mutation = useMutation({ mutationFn: deleteUser, retry: false });
  const [now, setNow] = useState(Date.now);
  const request = mutation.data?.data;
  const resendAt = request ? Date.parse(request.resendAvailableAtUtc) : 0;
  const waiting = Number.isFinite(resendAt) && resendAt > now;

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  return (
    <div className="mt-6">
      {mutation.isSuccess && (
        <div role="status" className="mb-4 rounded-photo border border-current p-4">
          <h2 className="font-bold">Проверьте почту</h2>
          <p className="mt-2 text-callout leading-relaxed">
            Письмо со ссылкой подтверждения отправлено на адрес вашего аккаунта{user?.email ? `: ${user.email}` : ''}.
            Проверьте также папку «Спам». Аккаунт пока не удалён: откройте ссылку из письма и подтвердите удаление или отмените запрос.
          </p>
          {waiting && <p className="mt-2 text-callout">Повторная отправка через {Math.ceil((resendAt - now) / 1000)} сек.</p>}
        </div>
      )}
      {mutation.isError && <p role="alert" className="mb-4 text-callout text-error">{getErrorMessage(mutation.error)}</p>}
      <button
        type="button"
        disabled={mutation.isPending || waiting}
        onClick={() => { setNow(Date.now()); mutation.mutate(); }}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-danger px-5 py-3 font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {mutation.isPending && <WobbleRing size={20} />}
        {mutation.isPending ? 'Отправляем…' : mutation.isSuccess ? 'Отправить письмо повторно' : 'Запросить удаление аккаунта'}
      </button>
    </div>
  );
};

const DeleteAccountPage: React.FC = () => {
  usePageTitle('Удаление аккаунта coffeepeek');
  const { user, isLoading } = useUser();

  return (
    <div className="min-h-screen" style={{ background: colors.background, color: colors.text }}><Header /><main id="main-content" className="px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-[680px]">
        <Link to="/" className="inline-flex min-h-11 items-center text-callout font-bold lowercase underline underline-offset-4">На главную</Link>
        <h1 className="site-title mb-6 mt-4 !text-[clamp(32px,6vw,52px)]">Удаление аккаунта coffeepeek.</h1>
        <section className="rounded-card border p-5 sm:p-8" style={{ background: colors.surface, borderColor: colors.border }}>
          <p className="leading-relaxed">Здесь можно запросить удаление аккаунта coffeepeek и связанных персональных данных. Устанавливать приложение не нужно.</p>
          <h2 className="site-heading mb-3 mt-6">Как удалить аккаунт.</h2>
          <ol className="list-decimal space-y-3 pl-5 leading-relaxed">
            <li>Войдите в аккаунт coffeepeek, который хотите удалить.</li>
            <li>Нажмите «Запросить удаление аккаунта». Мы отправим письмо на почту вашего аккаунта.</li>
            <li>Откройте ссылку из письма и подтвердите удаление. До подтверждения запрос можно отменить на той же странице.</li>
          </ol>
          <p className="mt-5 text-callout leading-relaxed" style={{ color: colors.textSecondary }}>Удаление аккаунта необратимо. Само открытие страницы и отправка письма ничего не удаляют.</p>
          {isLoading ? (
            <div role="status" aria-label="Проверяем вход" className="mt-6 flex justify-center"><WobbleRing size={32} /></div>
          ) : user ? <DeleteAccountRequest key={user.id} /> : (
            <Link to="/login" state={{ from: { pathname: '/profile/delete' } }} className="site-button mt-6">
              Войти для удаления аккаунта
            </Link>
          )}
        </section>
        <section className="mt-6 space-y-3 text-callout leading-relaxed" style={{ color: colors.textSecondary }}>
          <h2 className="site-heading" style={{ color: colors.text }}>Персональные данные.</h2>
          <p>Запрос касается аккаунта и связанных персональных данных. Условия обработки и хранения данных, включая предусмотренные законом исключения, описаны в <Link to="/privacy" className="underline underline-offset-4">политике конфиденциальности</Link>.</p>
          <p>Если не удаётся войти или получить письмо, напишите на <a href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent('Удаление аккаунта coffeepeek')}`} className="underline underline-offset-4">{LEGAL.contactEmail}</a> с темой «Удаление аккаунта coffeepeek» и укажите email аккаунта. Не отправляйте пароль.</p>
        </section>
      </div>
    </main></div>
  );
};

export default DeleteAccountPage;
