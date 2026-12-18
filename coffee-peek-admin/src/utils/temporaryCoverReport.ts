export const statuses = ['candidate', 'skip', 'duplicate', 'conflict', 'unconfirmed', 'invalid'] as const;
export type Status = typeof statuses[number];
export type PhotoSource = 'yandex_maps';
type PhotoPosition = 1 | 2 | 3;
export type ReportRow = {row: number; shopId: string | null; status: Status; reason: string; sha256: string | null; credit: string | null; expiresAt: string | null; source: PhotoSource | null; position: PhotoPosition | null};
export type Report = {batchId: string; profile: 'single-cover' | 'yandex-three'; asOf: string; rows: ReportRow[]};
const invalid = (): never => { throw new Error('Это не отчёт предварительной проверки v1.'); };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const optional = (v: unknown): string | null => v === null || typeof v === 'string' ? v : invalid();
export function parseReport(raw: string): Report {
  const d: unknown = JSON.parse(raw);
  if (!object(d) || d.schemaVersion !== 1 || d.mode !== 'dry-run' || typeof d.batchId !== 'string' || !d.batchId.trim() || typeof d.asOf !== 'string' || !Number.isFinite(Date.parse(d.asOf)) || !object(d.summary) || !Array.isArray(d.rows) || d.rows.length > 10000) return invalid();
  if (d.profile !== undefined && d.profile !== 'yandex-three') return invalid();
  const profile = d.profile === 'yandex-three' ? 'yandex-three' : 'single-cover';
  const ids = new Set<number>();
  const counts = new Map<Status, number>();
  const rows = d.rows.map((v: unknown): ReportRow => {
    if (!object(v) || typeof v.row !== 'number' || !Number.isSafeInteger(v.row) || v.row < 1 || ids.has(v.row) || !statuses.includes(v.status as Status) || typeof v.reason !== 'string') return invalid();
    ids.add(v.row);
    const status = v.status as Status;
    const sha256 = optional(v.sha256)?.toLowerCase() ?? null;
    const shopId = optional(v.shopId);
    if ((sha256 !== null && !/^[0-9a-f]{64}$/.test(sha256)) || (status === 'candidate' && (!sha256 || !shopId))) return invalid();
    const source = profile === 'yandex-three' ? v.source : null;
    const position = profile === 'yandex-three' ? v.position : null;
    if ((source !== null && source !== 'yandex_maps') ||
        (position !== null && position !== 1 && position !== 2 && position !== 3) ||
        (profile === 'yandex-three' && status === 'candidate' && (!source || !position))) return invalid();
    counts.set(status, (counts.get(status) ?? 0) + 1);
    return {row:v.row, shopId, status, source, position, reason:v.reason, sha256, credit:optional(v.credit), expiresAt:optional(v.expiresAt)};
  });
  const summary = d.summary;
  if (statuses.some(s => (summary[s] ?? 0) !== (counts.get(s) ?? 0))) return invalid();
  return {batchId:d.batchId, profile, asOf:d.asOf, rows};
}
export function filterRows(report: Report, shop: string, status: Status | '', source: PhotoSource | 'missing' | '' = '') {
  return report.rows.filter(r => (!source || (source === 'missing' ? r.source === null : r.source === source)) && (!status || r.status === status) && (!shop.trim() || r.shopId?.toLowerCase().includes(shop.trim().toLowerCase())));
}
export async function verifyPhoto(file: File, expected: string) {
  if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 20 * 1024 * 1024) return false;
  const bytes = await file.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') === expected;
}
