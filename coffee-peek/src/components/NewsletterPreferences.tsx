import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { newsletterApi, type NewsletterPreference } from '../api/newsletter';
import { getCatalogScope } from '../lib/catalogSession';
import { useUser } from '../contexts/UserContext';
import Button from './Button';

function SignedInNewsletterPreferences({ scope }: { scope: string }) {
  const cache = useQueryClient();
  const key = ['newsletter-preference', scope] as const;
  const preference = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => newsletterApi.get(signal),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const update = useMutation({
    retry: false,
    mutationFn: ({ enabled, revision }: { enabled: boolean; revision: string }) => {
      if (cache.getQueryData<NewsletterPreference>(key)?.revision !== revision)
        throw new DOMException('Stale newsletter preference', 'AbortError');
      return newsletterApi.set(enabled, revision, scope);
    },
    onMutate: () => cache.cancelQueries({ queryKey: key }),
    onSuccess: data => { if (getCatalogScope() === scope) cache.setQueryData(key, data); },
    onError: async () => {
      if (getCatalogScope() !== scope) return;
      // Conflict and lost response are both potentially stale; only the GET is repeated.
      cache.setQueryData(key, null);
      await preference.refetch();
    },
  });
  const data = preference.isError ? null : preference.data;
  const status = data?.status;
  const change = (enabled: boolean) => {
    if (data && !preference.isFetching && !update.isPending)
      update.mutate({ enabled, revision: data.revision });
  };

  return (
    <section id="newsletter-settings" className="mt-4 scroll-mt-6 rounded-photo border border-current/15 p-4">
      <h3 className="font-semibold">Новости coffeepeek по почте</h3>
      {preference.isError && !status ? (
        <div className="mt-2 grid gap-2">
          <p role="alert">Не удалось загрузить настройку рассылки.</p>
          <Button variant="secondary" onClick={() => void preference.refetch()}>Повторить</Button>
        </div>
      ) : !status ? <p className="mt-2" role="status">Проверяем подписку…</p> : (
        <>
          <p className="mt-2" role="status">
            {status === 'pending_confirmation'
              ? 'Включено по умолчанию. Письма начнут приходить только после вашего согласия и подтверждения адреса.'
              : status === 'pending_email_verification' ? 'Подтвердите адрес почты, чтобы получать новости.'
                : status === 'subscribed' ? 'Вы подписаны на новости coffeepeek.' : 'Новости на почту не приходят.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(status === 'pending_confirmation' || status === 'unsubscribed') && (
              <Button variant="secondary" disabled={update.isPending || preference.isFetching} onClick={() => change(true)}>
                Подписаться на новости
              </Button>
            )}
            {status !== 'unsubscribed' && (
              <Button variant="secondary" disabled={update.isPending || preference.isFetching} onClick={() => change(false)}>
                {status === 'subscribed' ? 'Отписаться' : 'Не получать новости'}
              </Button>
            )}
          </div>
        </>
      )}
      {update.isError && <p className="mt-2" role="alert">Не удалось подтвердить изменение. Проверьте текущее состояние и при необходимости выберите ещё раз.</p>}
    </section>
  );
}

export default function NewsletterPreferences() {
  const { user, isLoading } = useUser();
  if (isLoading || !user?.id) return null;
  const scope = getCatalogScope();
  return <SignedInNewsletterPreferences key={scope} scope={scope} />;
}
