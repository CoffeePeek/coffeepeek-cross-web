import { queryOptions } from '@tanstack/react-query';
import { getOwnerShops } from '../api/owner';

/**
 * Shop ownership is assigned per shop and does not add the global Owner role to the token,
 * so the panel asks the backend. This only opens the owner screens: every owner endpoint
 * still checks ownership of the requested shop itself.
 */
export const ownerAccessQuery = (userId: string) => queryOptions({
  queryKey: ['owner', 'access', userId],
  queryFn: async () => (await getOwnerShops()).data.length > 0,
});
