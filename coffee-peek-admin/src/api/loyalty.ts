import { API_ENDPOINTS } from './core/apiConfig';
import { httpClient } from './core/httpClient';

const owner = '/api/loyalty/owner';

export type LoyaltyStatus = 'Draft' | 'Active' | 'Paused' | 'Closing' | 'Closed';
export type LoyaltyBenefitKind = 'FreeDrink' | 'DrinkDiscount' | 'PermanentDiscount';
export type LoyaltyRules = {
  name: string;
  threshold: number;
  eligibleDrinkIds: string[];
  rewardDrinkIds: string[];
  pointIds: string[];
  /** Used only by the old register until it is removed. The page keeps the stored values. */
  discountedAccrual: boolean;
  rewardValidityDays: number;
  benefitKind: LoyaltyBenefitKind;
  discountPercent: number | null;
  stampIntervalHours: number;
  printedQrStamps: boolean;
  stampValidityDays: number | null;
};

type Business = { businessId: string; shopIds: string[]; pointIds: string[] };
type ProgramSummary = { programId: string; status: LoyaltyStatus | number };
type ProgramDto = ProgramSummary & {
  businessId: string;
  name: string;
  revision: number;
  draft: LoyaltyRules;
  publishedRule: Omit<LoyaltyRules, 'name'> | null;
};
export type LoyaltyProgram = Omit<ProgramDto, 'status'> & { status: LoyaltyStatus };
export type LoyaltySetup = { business: Business | null; program: LoyaltyProgram | null; blocked?: string };
type Page<T> = { items: T[]; nextCursor: string | null };
type MenuItem = { drinkDefinitionId?: string; slug: string; nameRu: string; nameEn: string; availability: string | number };
export type LoyaltyDrink = { id: string; name: string };

const statuses: readonly LoyaltyStatus[] = ['Draft', 'Active', 'Paused', 'Closing', 'Closed'];

function statusOf(status: ProgramSummary['status']): LoyaltyStatus {
  const value = typeof status === 'number' ? statuses[status] : status;
  if (!value || !statuses.includes(value)) throw new Error('Сервер вернул неизвестный статус программы.');
  return value;
}

function normalize(program: ProgramDto): LoyaltyProgram {
  return { ...program, status: statusOf(program.status) };
}

async function list<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const { data }: { data: Page<T> } = await httpClient.get<Page<T>>(path, {
      params: { limit: 50, ...(cursor ? { cursor } : {}) },
      signal,
    });
    items.push(...data.items);
    cursor = data.nextCursor;
  } while (cursor);
  return items;
}

export async function readLoyaltySetup(shopId: string, signal?: AbortSignal): Promise<LoyaltySetup> {
  const businesses = await list<Business>(`${owner}/businesses`, signal);
  const business = businesses.find((item) => item.shopIds.includes(shopId)) ?? null;
  if (!business) return { business: null, program: null };
  if (business.shopIds.length !== 1 || business.pointIds.length !== 1) {
    return { business, program: null, blocked: 'Точка уже входит в общую программу сети. Здесь можно настроить только отдельную точку.' };
  }

  const programs = await list<ProgramSummary>(`${owner}/businesses/${business.businessId}/programs`, signal);
  const live = programs.find((item) => ['Active', 'Paused', 'Closing'].includes(statusOf(item.status)));
  const drafts = programs.filter((item) => statusOf(item.status) === 'Draft');
  if (!live && drafts.length > 1) {
    return { business, program: null, blocked: 'У точки несколько черновиков. Панель не будет выбирать один из них автоматически.' };
  }
  const choice = live ?? drafts[0];
  if (!choice) return { business, program: null };
  const { data } = await httpClient.get<ProgramDto>(`${owner}/programs/${choice.programId}`, {
    params: { businessId: business.businessId },
    signal,
  });
  const program = normalize(data);
  const pointId = business.pointIds[0];
  if ([program.draft, program.publishedRule].some((rule) => rule && (rule.pointIds.length !== 1 || rule.pointIds[0] !== pointId))) {
    return { business, program, blocked: 'В сохранённых условиях указаны другие точки. Панель не будет менять их автоматически.' };
  }
  return { business, program, blocked: program.status === 'Closing' ? 'Программа закрывается. Изменить её сейчас нельзя.' : undefined };
}

export async function readLoyaltyDrinks(slug: string, signal?: AbortSignal): Promise<LoyaltyDrink[]> {
  const { data } = await httpClient.get<{ menu?: { items?: MenuItem[] } }>(API_ENDPOINTS.COFFEE_SHOP.BY_SLUG(slug), {
    requiresAuth: false,
    cache: 'no-store',
    signal,
  });
  const present = data.menu?.items?.filter((item) => (item.availability === 'Present' || item.availability === 1) && item.slug !== 'other') ?? [];
  if (present.some((item) => !item.drinkDefinitionId)) {
    throw new Error('Сервер ещё не отдаёт идентификаторы напитков. Обновите страницу после выкладки API.');
  }
  return present.flatMap((item) => item.drinkDefinitionId
    ? [{ id: item.drinkDefinitionId, name: item.nameRu || item.nameEn || item.slug }]
    : []);
}

/** The permanent QR of the café. It also works without a program: the link then opens an ordinary check-in. */
export async function readPrintedQr(shopId: string, signal?: AbortSignal): Promise<{ shopName: string; url: string }> {
  return (await httpClient.get<{ shopName: string; url: string }>(`${owner}/shops/${shopId}/printed-qr`, { signal })).data;
}

export async function bindLoyaltyShop(shopId: string, title: string, requestId: string): Promise<Business> {
  return (await httpClient.post<Business>(`${owner}/businesses`, { title, shopIds: [shopId], requestId })).data;
}

export async function saveLoyaltyDraft(
  businessId: string, rules: LoyaltyRules, requestId: string, program: LoyaltyProgram | null
): Promise<LoyaltyProgram> {
  const response = program
    ? await httpClient.put<ProgramDto>(`${owner}/programs/${program.programId}/draft`, {
      businessId, rules, requestId, expectedRevision: program.revision,
    })
    : await httpClient.post<ProgramDto>(`${owner}/businesses/${businessId}/programs/drafts`, { rules, requestId });
  return normalize(response.data);
}

export async function changeLoyaltyStatus(program: LoyaltyProgram, action: 'publish' | 'pause' | 'resume', requestId: string) {
  const { data } = await httpClient.post<ProgramDto>(`${owner}/programs/${program.programId}/${action}`, {
    businessId: program.businessId, expectedRevision: program.revision, requestId,
  });
  return normalize(data);
}
