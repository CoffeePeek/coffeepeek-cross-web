import { httpClient } from './core/httpClient';

const visits = (shopId: string) => `/api/loyalty/owner/shops/${shopId}/visits`;

export type LoyaltyVisit = {
  visitId: string;
  createdAtUtc: string;
  /** The guest's card in this program. The server does not say whose account it is. */
  guestId: string;
  drink: { drinkId: string; slug: string; nameRu: string; nameEn: string };
  qr: 'Printed' | 'Phone';
  result: 'Stamp' | 'Benefit';
  repeatAttemptAtUtc: string | null;
  cancellation: { cancelledAtUtc: string; reason: string } | null;
  canCancel: boolean;
};
export type LoyaltyVisitPage = { items: LoyaltyVisit[]; nextCursor: string | null };
export type LoyaltyFlaggedGuest = {
  guestId: string; visits: number; repeatAttempts: number; oftenAtLimit: boolean; printedQrOnly: boolean;
};
export type LoyaltySummary = {
  stamps: number; benefits: number; guests: number; cancelledStamps: number; flaggedGuests: LoyaltyFlaggedGuest[];
};

export async function readLoyaltyVisits(
  shopId: string, guestId: string | null, cursor: string | null, signal?: AbortSignal
): Promise<LoyaltyVisitPage> {
  const { data } = await httpClient.get<LoyaltyVisitPage>(visits(shopId), {
    params: { limit: 20, ...(guestId ? { guestId } : {}), ...(cursor ? { cursor } : {}) },
    signal,
  });
  return data;
}

export async function readLoyaltySummary(shopId: string, days: number, signal?: AbortSignal): Promise<LoyaltySummary> {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  const { data } = await httpClient.get<LoyaltySummary>(`${visits(shopId)}/summary`, {
    params: { from: from.toISOString(), to: to.toISOString() },
    signal,
  });
  return data;
}

/** Repeating the call is safe: the server returns the first cancellation. */
export async function cancelLoyaltyStamp(shopId: string, visitId: string, reason: string): Promise<LoyaltyVisit> {
  return (await httpClient.post<LoyaltyVisit>(`${visits(shopId)}/${visitId}/cancel`, { reason })).data;
}
