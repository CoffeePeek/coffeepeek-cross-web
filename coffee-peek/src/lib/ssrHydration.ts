import type { PublicAddress } from '../api/publicAddresses';
import type { CheckInDto } from '../api/coffeeshop';
import { normalizeCheckInDto } from '../api/core/checkInNormalize';

interface SsrAddressPayload<T = unknown> {
  kind: 'shops' | 'users';
  segment: string;
  address: PublicAddress;
  data: T;
}

interface SsrCheckInPayload<T = unknown> {
  kind: 'check-in';
  id: string;
  data: T;
}

type SsrPayload = SsrAddressPayload | SsrCheckInPayload;

function readPayload(): { element: HTMLElement; payload: SsrPayload } | null {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  const element = document.getElementById('coffeepeek-ssr-data');
  const raw = element?.textContent;
  if (!element || !raw) return null;
  try {
    const payload = JSON.parse(raw) as SsrPayload;
    if (!payload || typeof payload !== 'object') return null;
    return { element, payload };
  } catch {
    return null;
  }
}

export function consumeSsrAddressData<T>(kind: string, segment: string): { address: PublicAddress; data: T } | undefined {
  const entry = readPayload();
  if (!entry || entry.payload.kind === 'check-in' || entry.payload.kind !== kind) return undefined;
  const { payload, element } = entry;
  const matches = payload.segment === segment || payload.address?.slug === segment;
  if (!matches || !payload.address?.slug || !payload.data) return undefined;
  element.remove();
  return { address: payload.address, data: payload.data as T };
}

export function consumeSsrCheckInData(id?: string): CheckInDto | undefined {
  if (!id) return undefined;
  const entry = readPayload();
  if (!entry || entry.payload.kind !== 'check-in') return undefined;
  const { payload, element } = entry;
  if (payload.id !== id || !payload.data) return undefined;
  element.remove();
  return normalizeCheckInDto(payload.data as CheckInDto);
}
