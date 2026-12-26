import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '../contexts/UserContext';
import { attributionApi } from '../api/attribution';
import { useTheme } from '../contexts/ThemeContext';
import { LEGAL_ROUTES } from '../constants/legalRoutes';
import {
  ANALYTICS_CONSENT_EVENT,
  ANALYTICS_CONSENT_KEY,
  getAnalyticsConsent,
  setAnalyticsConsent,
} from '../lib/analyticsConsent';
import Button from './Button';

const AnalyticsConsentSettings: React.FC = () => {
  const { theme } = useTheme();
  const { user, isLoading } = useUser();
  const client = useQueryClient();
  const [consent, updateConsent] = useState<ReturnType<typeof getAnalyticsConsent>>(null);
  const isDark = theme === 'dark';
  const linkClass = `${isDark ? 'text-[#EAB308]' : 'text-amber-700'} hover:underline font-medium`;
  const account = useQuery({ queryKey: ['analytics-preference', user?.id], queryFn: ({ signal }) => attributionApi.preference(signal), enabled: !!user?.id && !isLoading, staleTime: 0, gcTime: 0, retry: false });
  const update = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => attributionApi.setPreference(id, enabled),
    onSuccess: () => client.invalidateQueries({ queryKey: ['analytics-preference'] }),
  });

  useEffect(() => {
    const syncConsent = () => updateConsent(getAnalyticsConsent());
    // Read after mount: the prerendered page cannot know the visitor's choice.
    syncConsent();
    const onStorage = (event: StorageEvent) => {
      if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) syncConsent();
    };
    window.addEventListener(ANALYTICS_CONSENT_EVENT, syncConsent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, syncConsent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return (
    <div id="analytics-settings" className={`mt-4 scroll-mt-6 rounded-xl border p-4 ${isDark ? 'border-[#3D2F28]' : 'border-gray-200'}`}>
      <h3 className={`font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>Настройки аналитики PostHog</h3>
      <p className={`mt-2 mb-3 ${isDark ? 'text-[#A39E93]' : 'text-gray-600'}`} role="status">
        {consent === 'accepted'
          ? 'Согласие для этого браузера принято. Для вошедшего пользователя также учитывается настройка аккаунта.'
          : consent === 'declined'
            ? 'Аналитика выключена. События о посещениях и действиях в PostHog не отправляются.'
            : 'Аналитика выключена, пока вы не дадите согласие.'}
      </p>
      <Button
        variant="secondary"
        className="w-full sm:w-auto"
        onClick={() => setAnalyticsConsent(consent === 'accepted' ? 'declined' : 'accepted')}
      >
        {consent === 'accepted' ? 'Выключить аналитику и отозвать согласие' : 'Включить аналитику PostHog'}
      </Button>
      <p className={`mt-3 text-sm leading-relaxed ${isDark ? 'text-[#A39E93]' : 'text-gray-600'}`}>
        Этот выбор действует для браузера. Настройка аккаунта ниже применяется также в приложении.
        Выключение не ограничивает функции Сервиса и не удаляет
        ранее переданные события.
      </p>
      {user?.id && <div className="mt-4 grid gap-3 border-t border-current/10 pt-4">
        <h4 className="font-semibold">Аналитика аккаунта</h4>
        {account.isError ? <><p role="alert">Не удалось проверить настройку аккаунта. Сбор приостановлен.</p><Button variant="secondary" onClick={() => void account.refetch()}>Повторить проверку</Button></> : account.data?.accountId === user.id ? <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={update.isPending && update.variables.id === user.id ? update.variables.enabled : account.data.enabled} disabled={update.isPending || account.isFetching} onChange={event => {
          if (!event.target.checked) setAnalyticsConsent('declined');
          update.mutate({ id: user.id!, enabled: event.target.checked });
        }} />Разрешать аналитику аккаунта</label> : <p role="status">Проверяем настройку аккаунта…</p>}
        {update.isError && <p role="alert">Не удалось сохранить настройку аккаунта. Повторите попытку.</p>}
      </div>}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <a className={linkClass} href={`${LEGAL_ROUTES.privacy}#posthog`}>Какие данные собираются</a>
        <a className={linkClass} href={`${LEGAL_ROUTES.privacy}#data-deletion`}>Как удалить данные</a>
      </div>
    </div>
  );
};

export default AnalyticsConsentSettings;
