import { useEffect, useRef, useState } from 'react';
import { httpClient } from '../../api/core/httpClient';

interface Props { shopId: string; batch: string; files: File[]; expected: {position:number;sha256:string}[] }

export function PrivateStageTriple({shopId,batch,files,expected}: Props) {
  const valid = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(batch);
  const base = '/api/photos/private-review/'+encodeURIComponent(shopId)+'/'+encodeURIComponent(batch);
  const [limit,setLimit] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [urls,setUrls] = useState<string[]>([]);
  const scope = useRef<AbortController | null>(null);
  const held = useRef<string[]>([]);
  useEffect(()=>{
    if (!valid) return;
    const controller = new AbortController(); scope.current = controller;
    void httpClient.get<{privateReview:boolean;maxFileBytes:number}>(base+'/capability',{cache:'no-store',signal:controller.signal})
      .then(({data})=>{if (!controller.signal.aborted && data?.privateReview===true && Number.isSafeInteger(data.maxFileBytes) && data.maxFileBytes>0) setLimit(data.maxFileBytes);})
      .catch(()=>{/* Capability absent in production or inaccessible: stay local. */});
    return ()=>{controller.abort(); held.current.splice(0).forEach(URL.revokeObjectURL);};
  },[base,valid]);
  if (!limit) return null;
  const tooLarge=files.some(file=>file.size>limit);
  async function stage() {
    const signal=scope.current?.signal;
    if (!signal || signal.aborted || busy || tooLarge) return;
    const created:string[]=[];
    setError('');setBusy(true);
    try {
      const body=new FormData();for (const file of files) body.append('files',file,'review-image');
      const staged=await httpClient.post<{staged:boolean}>(base,body,{headers:{'X-CoffeePeek-Photo-Review':'1'},signal});
      if (staged.data?.staged!==true) throw new Error();
      for (const {position,sha256} of expected) {
        const blob=await httpClient.getBlob(base+'/'+position,signal);
        if (!['image/png','image/jpeg','image/webp'].includes(blob.type) || blob.size>limit) throw new Error();
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
        if (Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==sha256) throw new Error();
        const url=URL.createObjectURL(blob);created.push(url);
        const image=new Image();image.src=url;await image.decode();
      }
      if (!signal.aborted) {held.current=created.splice(0);setUrls([...held.current]);}
    } catch { if (!signal.aborted) setError('Не удалось подтвердить загрузку и чтение всей тройки. Проверьте разрешения и повторите.'); }
    finally {created.forEach(URL.revokeObjectURL);if (!signal.aborted) setBusy(false);}
  }
  return <section aria-label="Закрытая проверка на сервере" className="space-y-2">
    {!urls.length && <><p>Только для администраторов тестового окружения. В публичной карточке этих фото не будет.</p>
      <button type="button" className="rounded border px-3 py-2" disabled={busy || tooLarge} onClick={()=>void stage()}>
        {busy?'Проверяем сохранение…':'Сохранить три фото для закрытой проверки'}</button>
      {tooLarge && <p>Лимит закрытой загрузки: {Math.floor(limit/1024/1024)} МБ на файл.</p>}</>}
    {error && <p role="alert">{error}</p>}
    {!!urls.length && <><p role="status">Три фото считаны из закрытого хранилища. В галерею не опубликованы.</p>
      <ul className="grid gap-3 sm:grid-cols-3">{urls.map((url,i)=><li key={url}><img src={url} alt={'Закрытая проверка, фото '+(i+1)} className="max-w-full rounded" />
        <span className="rounded bg-muted px-2 py-1 text-xs">Яндекс Карты</span> · Фото №{i+1}</li>)}</ul></>}
  </section>;
}
