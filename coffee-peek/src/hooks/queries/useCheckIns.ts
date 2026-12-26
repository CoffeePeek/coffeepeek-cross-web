import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '../../contexts/UserContext';
import { normalizeResponseData } from '../../api/core/interceptors';
import { readPageData } from '../../lib/pageData';
import { getCatalogScope } from '../../lib/catalogSession';
import { invalidateProtectedPhotos } from '../../lib/photoSession';
import { captureAnalyticsEvent } from '../../lib/analytics';
import type { CheckInFlow } from '../../lib/checkInAnalytics';
import {
  createCheckIn, getCheckIns, getCheckInsByDateRange, getCheckInById, getPublicCheckIns, getFeed,
  updateCheckIn, changeCheckInVisibility, deleteCheckIn, setCheckInHelpful,
  type CheckInDto, type PublicCheckInFilters, type UpdateCheckInRequest, type CheckInVisibility,
} from '../../api/coffeeshop';

export const checkInKeys = { all: ['checkIns'] as const };

export function useCheckIns(page = 1, pageSize = 10, enabled = true) {
  const { user, isLoading } = useUser();
  return useQuery({ queryKey: [...checkInKeys.all, 'mine', getCatalogScope(), { page, pageSize }],
    queryFn: () => getCheckIns(page, pageSize).then(r => r.data), enabled: enabled && !isLoading && !!user });
}

export function useCheckIn(id?: string) {
  const { isLoading } = useUser();
  return useQuery({ queryKey: [...checkInKeys.all, 'detail', getCatalogScope(), id],
    queryFn: () => getCheckInById(id!).then(r => r.data),
    // Shown at once and still refetched: the server HTML may come from the CDN cache.
    initialData: () => {
      const body = readPageData('check-ins', id) as { data?: unknown } | undefined;
      return body?.data ? normalizeResponseData<CheckInDto>(body.data) : undefined;
    }, initialDataUpdatedAt: 0, enabled: !!id && !isLoading });
}

export function usePublicCheckIns(filters: Omit<PublicCheckInFilters, 'cursor'>, enabled = true) {
  const { isLoading } = useUser();
  return useInfiniteQuery({ queryKey: [...checkInKeys.all, 'public', getCatalogScope(), filters], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => getPublicCheckIns({ ...filters, cursor: pageParam }, signal).then(r => r.data),
    getNextPageParam: page => page.nextCursor ?? undefined, gcTime: 0, enabled: enabled && !isLoading });
}

export function useFeed(filters: Omit<PublicCheckInFilters, 'cursor'> = {}) {
  const { isLoading } = useUser();
  return useInfiniteQuery({ queryKey: [...checkInKeys.all, 'feed', getCatalogScope(), filters], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => getFeed({ ...filters, cursor: pageParam }).then(r => r.data),
    getNextPageParam: page => page.nextCursor ?? undefined, gcTime: 0, enabled: !isLoading });
}

export function useCheckInsByDateRange(from: string, to: string, enabled = true) {
  const { user, isLoading } = useUser();
  return useQuery({ queryKey: [...checkInKeys.all, 'calendar', getCatalogScope(), { from, to }],
    queryFn: () => getCheckInsByDateRange({ from, to }), enabled: enabled && !isLoading && !!user && !!(from && to) });
}

export function useInvalidateCheckIns() {
  const client = useQueryClient();
  return () => Promise.all([
    client.invalidateQueries({ queryKey: checkInKeys.all }),
    client.invalidateQueries({ queryKey: ['coffeeShops'] }),
    client.invalidateQueries({ queryKey: ['publicAddress'] }),
    client.invalidateQueries({ queryKey: ['publicStats'] }),
    client.invalidateQueries({ queryKey: ['userProfile'] }),
  ]);
}

export function useCreateCheckIn(flow?: CheckInFlow) {
  const invalidate = useInvalidateCheckIns();
  return useMutation({
    mutationFn: createCheckIn,
    onSuccess: (response, request) => {
      if (response.data) {
        captureAnalyticsEvent('check_in_created', {
          kind: 'visit', visibility: response.data.visibility, has_photos: !!request.photos?.length,
          ...(flow ? { flow_id: flow.flow_id, source: flow.source, duration_ms: Math.max(0, Date.now() - flow.started_at) } : {}),
        });
      }
      return invalidate();
    },
  });
}

export function useUpdateCheckIn() {
  const invalidate = useInvalidateCheckIns();
  return useMutation({ mutationFn: ({ id, request }: { id: string; request: UpdateCheckInRequest }) => updateCheckIn(id, request), onSuccess: () => { invalidateProtectedPhotos(); return invalidate(); } });
}

export function useCheckInVisibility() {
  const invalidate = useInvalidateCheckIns();
  return useMutation({ mutationFn: ({ id, visibility }: { id: string; visibility: CheckInVisibility }) => changeCheckInVisibility(id, visibility), onSuccess: () => { invalidateProtectedPhotos(); return invalidate(); } });
}

export function useDeleteCheckIn() {
  const invalidate = useInvalidateCheckIns();
  return useMutation({ mutationFn: deleteCheckIn, onSuccess: () => { invalidateProtectedPhotos(); return invalidate(); } });
}

export function useCheckInHelpful() {
  const invalidate = useInvalidateCheckIns();
  return useMutation({ mutationFn: ({ id, helpful }: { id: string; helpful: boolean }) => setCheckInHelpful(id, helpful), onSuccess: invalidate });
}
