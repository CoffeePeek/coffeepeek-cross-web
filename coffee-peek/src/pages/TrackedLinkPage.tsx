import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { attributionApi } from '../api/attribution';
import { getAttribution } from '../lib/attribution';
import { publicLinkCode } from '../lib/attributionEntry';

/** SPA fallback; production GET /l is normally handled by the gateway rewrite. */
export default function TrackedLinkPage() {
  const { code: value } = useParams();
  const code = publicLinkCode(value ?? null);
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!code) { setError('Ссылка недействительна.'); return; }
    const controller = new AbortController();
    setError('');
    void attributionApi.resolve(code, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (!/^\/(?!\/)/.test(result.canonicalPath) || /[?#\\]/.test(result.canonicalPath) || result.canonicalPath.startsWith('/l/')) throw new Error('Invalid destination');
      getAttribution().setCode(code);
      navigate(result.canonicalPath, { replace: true });
    }).catch(cause => {
      if (controller.signal.aborted) return;
      setError((cause as { status?: number })?.status === 410 ? 'Ссылка больше не действует.' : (cause as { status?: number })?.status === 404 ? 'Ссылка не найдена.' : 'Не удалось открыть ссылку. Повторите попытку.');
    });
    return () => controller.abort();
  }, [code, navigate, attempt]);
  return <main className="mx-auto grid min-h-[50vh] max-w-md content-center gap-4 px-5 text-center">
    <p role={error ? 'alert' : 'status'}>{error || 'Открываем ссылку…'}</p>
    {error && <button className="min-h-11 underline" onClick={() => setAttempt(value => value + 1)}>Повторить</button>}
    <Link className="min-h-11 underline" to="/">На главную</Link>
  </main>;
}
