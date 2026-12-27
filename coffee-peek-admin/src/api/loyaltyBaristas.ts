import { httpClient } from './core/httpClient';

const baristas = (shopId: string) => `/api/loyalty/owner/shops/${shopId}/baristas`;

export type LoyaltyBarista = {
  /** The same from the invitation until the access is removed. */
  id: string;
  /** Empty when the account is deleted or blocked. */
  userName: string | null;
  profilePath: string | null;
  status: 'Invited' | 'Expired' | 'Active';
  sinceUtc: string;
  expiresAtUtc: string | null;
};

export async function readBaristas(shopId: string, signal?: AbortSignal): Promise<LoyaltyBarista[]> {
  return (await httpClient.get<LoyaltyBarista[]>(baristas(shopId), { signal })).data;
}

/** Repeating the call is safe: the server returns the current invitation or access. */
export async function inviteBarista(shopId: string, userName: string): Promise<LoyaltyBarista> {
  return (await httpClient.post<LoyaltyBarista>(baristas(shopId), { userName })).data;
}

/** Withdraws an invitation or the access. Returns who is left. */
export async function removeBarista(shopId: string, id: string): Promise<LoyaltyBarista[]> {
  return (await httpClient.post<LoyaltyBarista[]>(`${baristas(shopId)}/${id}/remove`)).data;
}
