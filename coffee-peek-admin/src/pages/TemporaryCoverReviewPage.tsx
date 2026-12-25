import { useEffect, useRef, useState } from 'react';
import { filterRows, parseReport, statuses, verifyPhoto } from '../utils/temporaryCoverReport';
import type { PhotoSource, Report, ReportRow, Status } from '../utils/temporaryCoverReport';

const labels: Record<Status,string> = {candidate:'Для согласования', skip:'Пропущено', duplicate:'Дубликат', conflict:'Конфликт', unconfirmed:'Не подтверждено', invalid:'Некорректно'};

function Photo({ row }: { row: ReportRow }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    let generated = '';
    setUrl(''); setError('');
    if (file && row.sha256) void verifyPhoto(file, row.sha256).then(ok => {
      if (!current) return;
      if (!ok) { setError('Файл не совпадает с отчётом или формат не поддерживается.'); return; }
      generated = URL.createObjectURL(file);
      setUrl(generated);
    }).catch(() => { if (current) setError('Не удалось проверить файл.'); });
    return () => { current = false; if (generated) URL.revokeObjectURL(generated); };
  }, [file, row.sha256]);
  if (!row.sha256) return null;
  return <div className="space-y-2">
    <label className="block text-sm">Сверить фотографию (JPEG, PNG или WebP, до 20 МБ)
      <input className="block max-w-full" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} />
    </label>
    {error && <p role="alert">{error}</p>}
    {url && <img alt={'Фото для кофейни ' + (row.shopId ?? 'без ID')} src={url} className="max-h-64 max-w-full rounded-lg object-contain" />}
  </div>;
}

export default function TemporaryCoverReviewPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [shop, setShop] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const [source, setSource] = useState<PhotoSource | 'missing' | ''>('');
  const [limit, setLimit] = useState(30);
  const generation = useRef(0);
  async function open(file?: File) {
    const version = ++generation.current;
    setReport(null); setError(''); setShop(''); setStatus(''); setSource(''); setLimit(30);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError('Отчёт больше 5 МБ.'); return; }
    try { const result = parseReport(await file.text()); if (generation.current === version) setReport(result); }
    catch { if (generation.current === version) setError('Не удалось прочитать отчёт предварительной проверки v1.'); }
  }
  const rows = report ? filterRows(report,shop,status,source) : [];
  return <main className="max-w-3xl space-y-4">
    <h1 className="text-2xl font-bold">Предпросмотр временных обложек</h1>
    <p>Откройте JSON-отчёт одной партии. Файлы остаются в браузере: этот экран ничего не публикует и не удаляет.</p>
    <label className="block">Отчёт партии (JSON)<input type="file" className="block max-w-full" accept=".json,application/json" onChange={e => void open(e.target.files?.[0])} /></label>
    {error && <p role="alert">{error}</p>}
    {report && <><p className="break-all">Партия: {report.batchId} · {report.asOf}</p>
      <div className="flex flex-wrap gap-3"><label>ID кофейни<input className="block border rounded px-2 py-1" value={shop} onChange={e => { setShop(e.target.value); setLimit(30); }} /></label>
      <label>Статус<select className="block border rounded px-2 py-1" value={status} onChange={e => { setStatus(e.target.value as Status | ''); setLimit(30); }}><option value="">Все</option>{statuses.map(s => <option key={s} value={s}>{labels[s]}</option>)}</select></label>
      {report.profile === 'yandex-three' && <label>Источник по отчёту<select className="block border rounded px-2 py-1" value={source} onChange={e => { setSource(e.target.value as PhotoSource | 'missing' | ''); setLimit(30); }}><option value="">Все</option><option value="yandex_maps">Яндекс Карты</option><option value="missing">Не указан</option></select></label>}</div>
      <p>Найдено: {rows.length} из {report.rows.length}</p>
      {rows.slice(0,limit).map(r => <article key={r.row} className="rounded-xl border p-3 space-y-2 break-words"><h2 className="font-semibold">{labels[r.status]} · строка {r.row}</h2><p>ID кофейни: {r.shopId ?? 'не указан'}</p>{report.profile === 'yandex-three' && <p>Источник по отчёту: {r.source === 'yandex_maps' ? 'Яндекс Карты' : 'не указан'}{r.position && ` · фото ${r.position} из 3`}</p>}<p>{r.reason}</p>{r.credit && <p>Автор: {r.credit}</p>}{r.expiresAt && <p>Срок: {r.expiresAt}</p>}<Photo row={r}/></article>)}
      {rows.length > limit && <button type="button" className="rounded border px-3 py-2" onClick={() => setLimit(n => n + 30)}>Показать ещё</button>}
    </>}
  </main>;
}
