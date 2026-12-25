import { httpClient } from './core/httpClient';
import { catalogMutationSignal, getCatalogScope } from '../lib/catalogSession';

const endpoint = '/api/v1/me/notifications/newsletter';
const statuses = ['pending_confirmation', 'pending_email_verification', 'subscribed', 'unsubscribed'] as const;

export interface NewsletterPreference {
  enabled: boolean;
  status: typeof statuses[number];
  revision: string;
}

export function parseNewsletterPreference(value: unknown): NewsletterPreference {
  if (!value || typeof value !== 'object' || !('enabled' in value) || typeof value.enabled !== 'boolean'
    || !('status' in value) || !('revision' in value) || typeof value.revision !== 'string'
    || !value.revision.trim()) throw new Error('Invalid newsletter preference');
  const status = statuses.find(option => option === value.status);
  if (!status || value.enabled !== (status !== 'unsubscribed')) throw new Error('Unknown newsletter preference status');
  return { enabled: value.enabled, status, revision: value.revision };
}

export const newsletterApi = {
  async get(signal?: AbortSignal): Promise<NewsletterPreference> {
    return parseNewsletterPreference(await httpClient.getRaw<unknown>(endpoint, { requiresAuth: true, signal }));
  },
  async set(enabled: boolean, revision: string, scope: string): Promise<NewsletterPreference> {
    if (getCatalogScope() !== scope || !revision.trim()) throw new DOMException('Stale newsletter preference', 'AbortError');
    const lease = catalogMutationSignal();
    try {
      return parseNewsletterPreference(await httpClient.putRaw<unknown>(endpoint, { enabled, revision },
        { signal: lease.signal, suppressAuthReplay: true }));
    } finally { lease.release(); }
  },
};
