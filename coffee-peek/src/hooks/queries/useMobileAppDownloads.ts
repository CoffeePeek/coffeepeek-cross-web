import { queryOptions, useQuery } from '@tanstack/react-query';
import { getMobileAppDownloads } from '../../api/mobileApp';

export const mobileAppDownloadsKeys = {
  all: ['mobileAppDownloads'] as const,
};

export const mobileAppDownloadsQuery = queryOptions({
  queryKey: mobileAppDownloadsKeys.all,
  queryFn: getMobileAppDownloads,
  staleTime: 5 * 60 * 1000,
});

export function useMobileAppDownloads() {
  return useQuery(mobileAppDownloadsQuery);
}
