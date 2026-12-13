import { useState, type FormEvent } from 'react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';
import type { WebsiteHealthReport } from '../domain/WebsiteHealthReport';

const COPY = {
  pt: { title: 'Verificar status de um site', description: 'Consulte o status HTTP, tempo de resposta, HTTPS e presença de cabeçalhos de segurança em uma única verificação HEAD. Não mede disponibilidade histórica nem comprova segurança.', label: 'URL pública (sem parâmetros)', check: 'Verificar site', loading: 'Verificando…', error: 'Não foi possível verificar este endereço. Confira o link ou tente novamente mais tarde.', limit: 'Limite de verificações atingido. Tente mais tarde.', unavailable: 'Verificação real temporariamente indisponível.', status: 'Status HTTP (HEAD)', time: 'Tempo total', redirects: 'Redirecionamentos', headers: 'Cabeçalhos presentes', empty: 'Nenhum dos cabeçalhos avaliados', https: 'Conexão HTTPS final' },
  en: { title: 'Website status checker', description: 'Check HTTP status, response time, HTTPS and security header presence in a single HEAD inspection. This does not measure historical uptime or prove security.', label: 'Public URL (without query parameters)', check: 'Check website', loading: 'Checking…', error: 'Could not check this address. Verify the link or try again later.', limit: 'Inspection limit reached. Try again later.', unavailable: 'Live inspection is temporarily unavailable.', status: 'HTTP status (HEAD)', time: 'Total time', redirects: 'Redirects', headers: 'Headers present', empty: 'None of the assessed headers', https: 'Final HTTPS connection' },
  es: { title: 'Comprobar el estado de un sitio web', description: 'Consulta el estado HTTP, tiempo de respuesta, HTTPS y presencia de encabezados de seguridad en una sola inspección HEAD. No mide disponibilidad histórica ni demuestra seguridad.', label: 'URL pública (sin parámetros)', check: 'Comprobar sitio', loading: 'Comprobando…', error: 'No se pudo comprobar esta dirección. Revisa el enlace o inténtalo más tarde.', limit: 'Límite de inspecciones alcanzado. Inténtalo más tarde.', unavailable: 'Inspección real temporalmente no disponible.', status: 'Estado HTTP (HEAD)', time: 'Tiempo total', redirects: 'Redirecciones', headers: 'Encabezados presentes', empty: 'Ninguno de los encabezados evaluados', https: 'Conexión HTTPS final' },
} satisfies Record<SupportedLang, Record<string, string>>;

export function PublicWebsiteCheck({ lang }: { lang: SupportedLang }) {
  const copy = COPY[lang];
  const [url, setUrl] = useState('');
  const [report, setReport] = useState<WebsiteHealthReport | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setReport(null);
    setMessage('');
    try {
      const response = await fetch('/api/website-check', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? copy.limit : response.status === 503 ? copy.unavailable : copy.error);
        return;
      }
      setReport(await response.json() as WebsiteHealthReport);
    } catch {
      setMessage(copy.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 space-y-4">
      <h2 className="text-xl font-semibold">{copy.title}</h2>
      <p className="text-sm text-[var(--text-secondary)]">{copy.description}</p>
      <form onSubmit={submit} className="flex flex-col sm:flex-row sm:items-end gap-3">
        <label className="flex flex-col gap-1 flex-1 text-sm" htmlFor="public-website-url">
          {copy.label}
          <input id="public-website-url" type="url" required maxLength={2048} value={url} onChange={(event) => setUrl(event.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2" placeholder="https://example.com" />
        </label>
        <button disabled={busy} type="submit" className="rounded-lg bg-[#E28413] px-4 py-2 font-semibold text-[#000022] disabled:opacity-50">{busy ? copy.loading : copy.check}</button>
      </form>
      <div aria-live="polite">
        {message && <p role="status">{message}</p>}
        {report && <div className="space-y-3">
          <p className="break-all font-semibold">{report.finalOrigin}</p>
          <dl className="grid grid-cols-2 gap-3">
            <div><dt>{copy.status}</dt><dd>{report.status}</dd></div>
            <div><dt>{copy.time}</dt><dd>{report.responseTimeMs} ms</dd></div>
            <div><dt>{copy.redirects}</dt><dd>{report.redirectCount}</dd></div>
            <div><dt>{copy.https}</dt><dd>{report.https ? 'HTTPS' : 'HTTP'}</dd></div>
          </dl>
          <p className="text-sm">{copy.headers}: {report.presentHeaders.join(', ') || copy.empty}</p>
          <time className="text-xs text-[var(--text-secondary)]" dateTime={report.checkedAt}>{report.checkedAt}</time>
        </div>}
      </div>
    </section>
  );
}
