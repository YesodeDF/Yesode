import { useState, type FormEvent } from 'react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';
import type { DiagnosticFindingCode, WebsiteHealthReport } from '../domain/WebsiteHealthReport';
import {
  CommercialCTA,
  ErrorState,
  FindingCard,
  MetricCard,
  PrivacyNotice,
  StatusIndicator,
  type StatusTone,
} from '../../ui/LabsPrimitives';

const COPY: Record<
  SupportedLang,
  {
    title: string;
    description: string;
    label: string;
    check: string;
    loading: string;
    error: string;
    limit: string;
    unavailable: string;
    privacy: string;
    status: string;
    time: string;
    redirects: string;
    headers: string;
    missingHeaders: string;
    compression: string;
    cache: string;
    empty: string;
    https: string;
    method: string;
    reachability: Record<WebsiteHealthReport['reachability'], { label: string; tone: StatusTone }>;
    findingsTitle: string;
    findings: Record<DiagnosticFindingCode, { title: string; explanation: string; recommendation: string }>;
    ctaTitle: string;
    ctaDescription: string;
    ctaButton: string;
  }
> = {
  pt: {
    title: 'Diagnóstico pontual de URL pública',
    description: 'Verifique status HTTP, tempo de resposta, HTTPS, redirecionamentos e cabeçalhos de segurança. Não mede disponibilidade histórica.',
    label: 'URL pública (sem parâmetros)',
    check: 'Analisar site',
    loading: 'Analisando...',
    error: 'Não foi possível verificar este endereço. Confira o link ou tente novamente.',
    limit: 'Limite de verificações atingido. Tente novamente em instantes.',
    unavailable: 'Verificação ao vivo temporariamente indisponível.',
    privacy: 'Nenhuma credencial ou corpo de página é armazenado. Apenas cabeçalhos públicos são inspecionados.',
    status: 'Status HTTP',
    time: 'Tempo de resposta',
    redirects: 'Redirecionamentos',
    headers: 'Cabeçalhos presentes',
    missingHeaders: 'Cabeçalhos ausentes',
    compression: 'Compressão',
    cache: 'Cache-Control',
    empty: 'Nenhum detectado',
    https: 'Protocolo final',
    method: 'Método',
    reachability: {
      reachable: { label: 'Acessível', tone: 'success' },
      blocked: { label: 'Bloqueado na origem (WAF/403)', tone: 'warning' },
      unreachable: { label: 'Erro no servidor', tone: 'danger' },
      partial: { label: 'Parcial', tone: 'info' },
    },
    findingsTitle: 'Observações e recomendações',
    findings: {
      waf_blocked: {
        title: 'Acesso bloqueado pelo servidor de destino',
        explanation: 'O servidor respondeu HTTP 403 ou 429 para a sonda automatizada. Isso não significa necessariamente que o site está fora do ar para visitantes.',
        recommendation: 'Verifique regras de WAF/firewall caso deseje permitir sondas de monitoramento.',
      },
      server_error: {
        title: 'Resposta de erro 5xx no servidor',
        explanation: 'A URL respondeu com erro interno de servidor durante a inspeção.',
        recommendation: 'Inspecione logs da aplicação e saúde de dependências imediatamente.',
      },
      no_https: {
        title: 'Conexão final sem HTTPS',
        explanation: 'O destino final não utilizou criptografia TLS/HTTPS.',
        recommendation: 'Configure certificado TLS válido e redirecionamento permanente HTTP → HTTPS.',
      },
      missing_hsts: {
        title: 'Cabeçalho HSTS ausente',
        explanation: 'Strict-Transport-Security não foi detectado na resposta HTTPS.',
        recommendation: 'Adicione Strict-Transport-Security para reforçar conexões HTTPS.',
      },
      missing_csp: {
        title: 'Content-Security-Policy não detectada',
        explanation: 'Nenhum cabeçalho Content-Security-Policy foi encontrado.',
        recommendation: 'Avalie definir uma CSP restritiva para mitigar XSS e injeção de scripts.',
      },
      missing_xcto: {
        title: 'X-Content-Type-Options ausente',
        explanation: 'O cabeçalho nosniff ajuda a evitar MIME-type sniffing nos navegadores.',
        recommendation: 'Configure X-Content-Type-Options: nosniff nas respostas HTTP.',
      },
    },
    ctaTitle: 'Seu site está acessível agora. Como você saberia se ele caísse de madrugada?',
    ctaDescription: 'Conheça o monitoramento contínuo da Yesode com alertas reais, histórico de latência e acompanhamento de incidentes.',
    ctaButton: 'Conhecer monitoramento contínuo',
  },
  en: {
    title: 'Live public URL diagnostic',
    description: 'Check HTTP status, response time, HTTPS, redirects and security headers in a single probe. Does not measure historical uptime.',
    label: 'Public URL (without query parameters)',
    check: 'Check website',
    loading: 'Checking...',
    error: 'Could not check this address. Verify the link or try again later.',
    limit: 'Inspection rate limit reached. Try again shortly.',
    unavailable: 'Live inspection is temporarily unavailable.',
    privacy: 'No credentials or page bodies are stored. Only public HTTP headers are inspected.',
    status: 'HTTP status',
    time: 'Response time',
    redirects: 'Redirects',
    headers: 'Present headers',
    missingHeaders: 'Missing headers',
    compression: 'Compression',
    cache: 'Cache-Control',
    empty: 'None detected',
    https: 'Final protocol',
    method: 'Method',
    reachability: {
      reachable: { label: 'Reachable', tone: 'success' },
      blocked: { label: 'Blocked by origin (WAF/403)', tone: 'warning' },
      unreachable: { label: 'Server error', tone: 'danger' },
      partial: { label: 'Partial', tone: 'info' },
    },
    findingsTitle: 'Findings & recommendations',
    findings: {
      waf_blocked: {
        title: 'Probe blocked by target server',
        explanation: 'The target returned HTTP 403 or 429 to the automated probe. This does not prove the site is down for regular visitors.',
        recommendation: 'Review WAF/firewall rules if you want external uptime probes allowed.',
      },
      server_error: {
        title: '5xx server error response',
        explanation: 'The target responded with an internal server error during inspection.',
        recommendation: 'Inspect application logs and upstream health immediately.',
      },
      no_https: {
        title: 'Final connection is not HTTPS',
        explanation: 'The final URL did not serve over TLS/HTTPS.',
        recommendation: 'Configure a valid TLS certificate and permanent HTTP → HTTPS redirect.',
      },
      missing_hsts: {
        title: 'HSTS header missing',
        explanation: 'Strict-Transport-Security was not detected on the HTTPS response.',
        recommendation: 'Add Strict-Transport-Security to enforce HTTPS in browsers.',
      },
      missing_csp: {
        title: 'Content-Security-Policy not detected',
        explanation: 'No Content-Security-Policy header was present.',
        recommendation: 'Consider adding a restrictive CSP to mitigate script injection.',
      },
      missing_xcto: {
        title: 'X-Content-Type-Options missing',
        explanation: 'The nosniff header prevents MIME-type sniffing in browsers.',
        recommendation: 'Configure X-Content-Type-Options: nosniff on HTTP responses.',
      },
    },
    ctaTitle: 'Your site is up right now. How would you know if it went down at 3 AM?',
    ctaDescription: 'Explore Yesode continuous monitoring with real alerts, latency history and incident tracking.',
    ctaButton: 'Explore continuous monitoring',
  },
  es: {
    title: 'Diagnóstico puntual de URL pública',
    description: 'Comprueba estado HTTP, tiempo de respuesta, HTTPS, redirecciones y encabezados de seguridad. No mide disponibilidad histórica.',
    label: 'URL pública (sin parámetros)',
    check: 'Analizar sitio',
    loading: 'Analizando...',
    error: 'No se pudo comprobar esta dirección. Revisa el enlace o inténtalo más tarde.',
    limit: 'Límite de inspecciones alcanzado. Inténtalo más tarde.',
    unavailable: 'Inspección en vivo temporalmente no disponible.',
    privacy: 'No se almacenan credenciales ni cuerpos de página. Solo se inspeccionan encabezados públicos.',
    status: 'Estado HTTP',
    time: 'Tiempo de respuesta',
    redirects: 'Redirecciones',
    headers: 'Encabezados presentes',
    missingHeaders: 'Encabezados ausentes',
    compression: 'Compresión',
    cache: 'Cache-Control',
    empty: 'Ninguno detectado',
    https: 'Protocolo final',
    method: 'Método',
    reachability: {
      reachable: { label: 'Accesible', tone: 'success' },
      blocked: { label: 'Bloqueado en origen (WAF/403)', tone: 'warning' },
      unreachable: { label: 'Error de servidor', tone: 'danger' },
      partial: { label: 'Parcial', tone: 'info' },
    },
    findingsTitle: 'Observaciones y recomendaciones',
    findings: {
      waf_blocked: {
        title: 'Acceso bloqueado por el servidor de destino',
        explanation: 'El servidor respondió HTTP 403 o 429 a la sonda automatizada. Esto no implica que el sitio esté caído para usuarios.',
        recommendation: 'Revisa las reglas de WAF/firewall si deseas permitir sondas de monitoreo.',
      },
      server_error: {
        title: 'Respuesta de error 5xx en servidor',
        explanation: 'La URL respondió con error interno durante la inspección.',
        recommendation: 'Revisa los logs de aplicación y dependencias de inmediato.',
      },
      no_https: {
        title: 'Conexión final sin HTTPS',
        explanation: 'El destino final no utilizó cifrado TLS/HTTPS.',
        recommendation: 'Configura un certificado TLS válido y redirección permanente HTTP → HTTPS.',
      },
      missing_hsts: {
        title: 'Encabezado HSTS ausente',
        explanation: 'No se detectó Strict-Transport-Security en la respuesta HTTPS.',
        recommendation: 'Añade Strict-Transport-Security para reforzar HTTPS.',
      },
      missing_csp: {
        title: 'Content-Security-Policy no detectada',
        explanation: 'No se encontró ningún encabezado Content-Security-Policy.',
        recommendation: 'Evalúa definir una CSP restrictiva para mitigar XSS.',
      },
      missing_xcto: {
        title: 'X-Content-Type-Options ausente',
        explanation: 'El encabezado nosniff evita MIME-type sniffing en navegadores.',
        recommendation: 'Configura X-Content-Type-Options: nosniff en las respuestas HTTP.',
      },
    },
    ctaTitle: 'Tu sitio funciona ahora. ¿Cómo sabrías si cae durante la madrugada?',
    ctaDescription: 'Conoce el monitoreo continuo de Yesode con alertas reales, historial de latencia y gestión de incidentes.',
    ctaButton: 'Conocer monitoreo continuo',
  },
};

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
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        setMessage(response.status === 429 ? copy.limit : response.status === 503 ? copy.unavailable : copy.error);
        return;
      }
      setReport((await response.json()) as WebsiteHealthReport);
    } catch {
      setMessage(copy.error);
    } finally {
      setBusy(false);
    }
  }

  const reachInfo = report ? copy.reachability[report.reachability || 'reachable'] : null;

  return (
    <section className="space-y-5 rounded-[var(--labs-radius-lg)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-6">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold text-[var(--labs-text-primary)]">{copy.title}</h2>
        <p className="text-sm text-[var(--labs-text-secondary)]">{copy.description}</p>
      </div>

      <form onSubmit={submit} className="flex flex-col sm:flex-row sm:items-end gap-3">
        <label className="flex flex-col gap-1.5 flex-1 text-sm font-medium text-[var(--labs-text-primary)]" htmlFor="public-website-url">
          <span>{copy.label}</span>
          <input
            id="public-website-url"
            type="url"
            required
            maxLength={2048}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            className="w-full min-h-11 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] px-3.5 py-2 text-[var(--labs-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--labs-brand)]"
            placeholder="https://example.com"
          />
        </label>
        <button
          disabled={busy}
          type="submit"
          className="min-h-11 rounded-[var(--labs-radius-sm)] bg-[var(--labs-brand)] px-5 py-2 font-semibold text-[#000022] hover:opacity-90 disabled:opacity-50"
        >
          {busy ? copy.loading : copy.check}
        </button>
      </form>

      <PrivacyNotice text={copy.privacy} />

      <div aria-live="polite" className="space-y-5">
        {message && <ErrorState message={message} />}

        {report && (
          <div className="space-y-5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--labs-border)] pb-4">
              <div>
                <div className="font-mono text-base font-semibold break-all text-[var(--labs-text-primary)]">
                  {report.finalOrigin}
                </div>
                <time className="text-xs text-[var(--labs-text-secondary)]" dateTime={report.checkedAt}>
                  {report.checkedAt} · {copy.method}: {report.methodUsed || 'HEAD'}
                </time>
              </div>
              {reachInfo && <StatusIndicator tone={reachInfo.tone} label={reachInfo.label} />}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MetricCard label={copy.status} value={report.status} />
              <MetricCard label={copy.time} value={`${report.responseTimeMs} ms`} />
              <MetricCard label={copy.https} value={report.https ? 'HTTPS' : 'HTTP'} tone={report.https ? 'success' : 'danger'} />
              <MetricCard label={copy.redirects} value={report.redirectCount} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--labs-text-primary)]">{copy.headers}</div>
                <div className="text-[var(--labs-text-secondary)] font-mono">
                  {report.presentHeaders.join(', ') || copy.empty}
                </div>
              </div>
              <div className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--labs-text-primary)]">
                  {copy.compression} / {copy.cache}
                </div>
                <div className="text-[var(--labs-text-secondary)] font-mono">
                  {report.compression || '—'} · {report.cacheControl || '—'}
                </div>
              </div>
            </div>

            {report.findings && report.findings.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-base font-semibold text-[var(--labs-text-primary)]">{copy.findingsTitle}</h3>
                {report.findings.map((finding) => {
                  const detail = copy.findings[finding.code];
                  return (
                    <FindingCard
                      key={finding.id}
                      title={detail.title}
                      severityLabel={finding.severity.toUpperCase()}
                      tone={finding.severity}
                      explanation={detail.explanation}
                      recommendation={detail.recommendation}
                    />
                  );
                })}
              </div>
            )}

            <CommercialCTA
              title={copy.ctaTitle}
              description={copy.ctaDescription}
              buttonLabel={copy.ctaButton}
              href={`https://yesode.com/${lang}#contact`}
            />
          </div>
        )}
      </div>
    </section>
  );
}
