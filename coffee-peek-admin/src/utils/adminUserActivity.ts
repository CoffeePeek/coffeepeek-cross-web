import type { AdminUserActivity, AdminUserActivityPeriod, AdminUserSortKey } from '../api/admin';

export const USER_ACTIVITY_PERIODS: { value: AdminUserActivityPeriod; label: string }[] = [
  { value: 'all', label: 'За всё время' },
  { value: 'week', label: 'Текущая неделя' },
  { value: 'month', label: 'Текущий месяц' },
];

export const USER_ACTIVITY_METRICS: { key: keyof AdminUserActivity; label: string }[] = [
  { key: 'homeCheckIns', label: 'Домашние чекины' },
  { key: 'shopCheckIns', label: 'Чекины в кофейнях' },
  { key: 'addedShops', label: 'Добавленные кофейни' },
  { key: 'addedRoasters', label: 'Добавленные обжарщики' },
  { key: 'edits', label: 'Правки' },
];

export const USER_SORT_OPTIONS: { key: AdminUserSortKey; label: string }[] = [
  { key: 'createdAtUtc', label: 'Дата регистрации' }, ...USER_ACTIVITY_METRICS,
];

export function readUserActivitySearch(params: URLSearchParams) {
  return {
    period: USER_ACTIVITY_PERIODS.find(option => option.value === params.get('period'))?.value ?? 'all',
    sortBy: USER_SORT_OPTIONS.find(option => option.key === params.get('sortBy'))?.key ?? 'createdAtUtc',
    sortDirection: params.get('sortDirection') === 'asc' ? 'asc' as const : 'desc' as const,
  };
}

export function userActivityPeriodLabel(period: AdminUserActivityPeriod): string {
  return USER_ACTIVITY_PERIODS.find(option => option.value === period)!.label;
}
