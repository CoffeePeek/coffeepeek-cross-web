import { useEffect, useRef, useState } from 'react';
import { parseReport } from '../../utils/temporaryCoverReport';

import { PrivateStageTriple } from './PrivateStageTriple';

type Preview = { position: number; url: string; sha256: string };
const limit = 8 * 1024 * 1024;
const invalid = (message: string): never => { throw new Error(message); };

async function matchImages(shopId: string, report: File, files: File[], urls: string[]) {
  if (report.size > 5 * 1024 * 1024) invalid('Отчёт больше 5 МБ.');
  const data = parseReport(await report.text());
  const rows = data.rows.filter(row => row.shopId === shopId);
  if (data.profile !== 'yandex-three' || rows.length !== 3 ||
      rows.some(r => r.status !== 'candidate' || r.source !== 'yandex_maps' || !r.sha256 || !r.position) ||
      new Set(rows.map(r => r.position)).size !== 3 || new Set(rows.map(r => r.sha256)).size !== 3)
    invalid('В отчёте нет трёх проверенных кандидатов для этой кофейни.');
  if (files.length !== 3) invalid('Выберите ровно три разных фотографии.');
  const result: Preview[] = [];
  for (const file of files) {
    if (!['image/jpeg','image/webp','image/png'].includes(file.type) || !file.size || file.size > limit)
      invalid('Нужны JPEG, PNG или WebP до 8 МБ каждый.');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const hex = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
    const row = rows.find(r => r.sha256 === hex);
    if (!row?.position || result.some(p => p.position === row.position))
      throw new Error('Состав файлов не совпадает с отчётом или выбран дубликат.');
    const url = URL.createObjectURL(file); urls.push(url);
    const image = new Image(); image.src = url;
    await image.decode();
    result.push({position: row.position, url, sha256: hex});
  }
  return {rows: result.sort((a,b) => a.position - b.position), batchId:data.batchId};
}

export function LocalImportPreview({shopId}: {shopId: string}) {
  const [report,setReport] = useState<File | null>(null);
  const [files,setFiles] = useState<File[]>([]);
  const [preview,setPreview] = useState<Preview[]>([]);
  const [batch,setBatch] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let disposed = false;
    const urls: string[] = [];
    const release = () => urls.splice(0).forEach(url => URL.revokeObjectURL(url));
    if (report && files.length) {
      setBusy(true);
      void matchImages(shopId,report,files,urls)
        .then(value => { if (!disposed) {setBatch(value.batchId); setPreview(value.rows);} })
        .catch((e: unknown) => { release(); if (!disposed) setError(e instanceof Error && e.name === 'Error' ? e.message : 'Не удалось прочитать отчёт или фотографию.'); })
        .finally(() => { if (disposed) release(); else setBusy(false); });
    }
    return () => { disposed = true; release(); };
  },[shopId,report,files]);
  const clear = () => { setPreview([]); setError(''); setBusy(false); };
  return <details className="space-y-2 rounded border p-3">
    <summary>Проверить три фото до импорта</summary>
    <p>Локальный предпросмотр. Проверка проходит в браузере. Без отдельного нажатия файлы никуда не отправляются.</p>
    <label className="block">Отчёт проверки JSON<input type="file" accept=".json,application/json" className="block max-w-full" onChange={e => {
      clear(); setFiles([]); if (input.current) input.current.value = ''; setReport(e.target.files?.[0] ?? null);
    }} /></label>
    <label className="block">Три фотографии<input ref={input} disabled={!report} type="file" multiple accept="image/jpeg,image/png,image/webp" className="block max-w-full" onChange={e => {
      clear(); setFiles(Array.from(e.target.files ?? []));
    }} /></label>
    {busy && <p role="status">Сверяем фотографии…</p>}
    {error && <p role="alert">{error}</p>}
    {preview.length === 3 && <ul aria-label="Локальный предпросмотр трёх фото" className="grid gap-3 sm:grid-cols-3">
      {preview.map(p => <li key={p.position}><img className="max-w-full rounded" src={p.url} alt={'Кандидат ' + p.position + ' из 3'} />
        <span className="rounded bg-muted px-2 py-1 text-xs">Яндекс Карты</span> · Фото №{p.position}</li>)}
    </ul>}
    {preview.length === 3 && <PrivateStageTriple shopId={shopId} batch={batch} files={files} expected={preview} />}
  </details>;
}
