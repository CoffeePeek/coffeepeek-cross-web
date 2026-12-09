import { useEffect, useState, useSyncExternalStore } from 'react';
import { httpClient, TokenManager } from '../api/core/httpClient';
import { getPhotoSession, subscribePhotoSession } from '../lib/photoSession';
import { ProtectedPhotoCache } from '../lib/photoCache';
import { createPhotoDisplay } from '../lib/photoDisplay';
import { parseJWT } from '../utils/jwt';

function credentialExpiry() {
  const token = TokenManager.getAccessToken();
  if (!token) return Infinity; // Anonymous public requests still require server authorization.
  const exp = parseJWT(token)?.exp;
  return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : 0;
}

const photos = new ProtectedPhotoCache((url, signal, etag) => httpClient.getPhotoResponse(url, signal, etag), {
  session: getPhotoSession, credentialExpiry,
});
subscribePhotoSession(() => photos.clear());

const resumeSubscribers = new Set<() => void>();
let listenersAttached = false;
const notifyResume = () => {
  for (const listener of resumeSubscribers) listener();
};

function subscribeResume(listener: () => void): () => void {
  resumeSubscribers.add(listener);
  if (!listenersAttached && typeof document !== 'undefined' && typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', notifyResume);
    window.addEventListener('focus', notifyResume);
    listenersAttached = true;
  }
  return () => {
    resumeSubscribers.delete(listener);
    if (resumeSubscribers.size === 0 && listenersAttached && typeof document !== 'undefined' && typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', notifyResume);
      window.removeEventListener('focus', notifyResume);
      listenersAttached = false;
    }
  };
}

/** Each display owns its URL; the bounded cache owns only encoded bytes and validators. */
export function useProtectedPhoto(url: string | undefined, enabled: boolean, cacheBinding?: string) {
  const session = useSyncExternalStore(subscribePhotoSession, getPhotoSession, getPhotoSession);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ url: string; binding?: string; session: number; src?: string; failed?: boolean }>();
  useEffect(() => {
    setResult(undefined);
    if (!url || !enabled) return;
    const display = createPhotoDisplay({
      acquire: revalidate => photos.acquire(url, session, cacheBinding, revalidate),
      credentialExpiry,
      isCurrent: () => session === getPhotoSession(),
      isVisible: () => document.visibilityState !== 'hidden',
      onChange: state => setResult({ url, binding: cacheBinding, session, ...state }),
    });
    const unsubscribeSession = subscribePhotoSession(display.stop);
    const unsubscribeResume = subscribeResume(display.resume);
    return () => {
      unsubscribeSession();
      unsubscribeResume();
      display.stop();
    };
  }, [url, cacheBinding, enabled, session, attempt]);
  const current = enabled && result && result.url === url && result.binding === cacheBinding && result.session === session ? result : undefined;
  return { src: current?.src, failed: current?.failed, retry: () => setAttempt(value => value + 1) };
}
