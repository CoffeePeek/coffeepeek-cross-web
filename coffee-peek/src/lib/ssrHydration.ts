import type { PublicAddress } from '../api/publicAddresses';
import type { CheckInDto } from '../api/coffeeshop';
import { normalizeCheckInDto } from '../api/core/checkInNormalize';

interface SsrAddressPayload<T = unknown> {
  kind: 'shops' | 'users' | 'roasters';
  segment: string;
  address: PublicAddress;
  data: T;
}

interface SsrCheckInPayload<T = unknown> {
  kind: 'check-in';
  id: string;
  data: T;
}

interface SsrPagePayload<T = unknown> {
  kind: 'picks' | 'pick' | 'coffee' | 'roasters-list' | 'shops-list';
  key?: string;
  data: T;
}

type SsrPayload = SsrAddressPayload | SsrCheckInPayload | SsrPagePayload;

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
  if (!entry || (entry.payload.kind !== 'shops' && entry.payload.kind !== 'users' && entry.payload.kind !== 'roasters') || entry.payload.kind !== kind) {
    return undefined;
  }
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

export function consumeSsrPageData<T>(kind: SsrPagePayload['kind'], key?: string): T | undefined {
  const entry = readPayload();
  if (!entry || entry.payload.kind !== kind) return undefined;
  const pagePayload = entry.payload as SsrPagePayload<T>;
  if (key !== undefined && pagePayload.key !== key) return undefined;
  if (pagePayload.data === undefined) return undefined;
  entry.element.remove();
  return pagePayload.data;
}
