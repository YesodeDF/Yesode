import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Footer, HeaderShell, SeoHead } from '@yesode/shared/ui';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';
import { getLabsAlternates, getLabsPath, LABS_BASE_URL } from '../../catalog/LabsPublicRoutes';
import {
  Base64Codec,
  RegexEvaluator,
  UuidGenerator,
  validateQrPayload,
  type RegexMatchItem,
  type UuidFormat,
} from '../domain/DeveloperToolsDomain';
import {
  DEVELOPER_TOOLS_CONTENT,
  type DeveloperToolSlug,
} from './DeveloperToolsContent';

const UI_COPY: Record<
  SupportedLang,
  {
    howItWorks: string;
    copy: string;
    copied: string;
    qrInput: string;
    qrEc: string;
    qrSize: string;
    qrDownloadPng: string;
    qrDownloadSvg: string;
    base64Input: string;
    base64Output: string;
    base64UrlSafe: string;
    encode: string;
    decode: string;
    uuidCount: string;
    uuidFormat: string;
    generate: string;
    regexPattern: string;
    regexFlags: string;
    regexInput: string;
    regexRun: string;
    regexNoMatches: string;
    regexMatchesCount: string;
  }
> = {
  pt: {
    howItWorks: 'Como funciona',
    copy: 'Copiar',
    copied: 'Copiado',
    qrInput: 'URL ou texto para QR Code',
    qrEc: 'Correção de erro',
    qrSize: 'Tamanho (px)',
    qrDownloadPng: 'Baixar PNG',
    qrDownloadSvg: 'Baixar SVG',
    base64Input: 'Entrada',
    base64Output: 'Resultado',
    base64UrlSafe: 'Usar Base64URL (seguro para URLs e JWT)',
    encode: 'Codificar',
    decode: 'Decodificar',
    uuidCount: 'Quantidade (1–100)',
    uuidFormat: 'Formato',
    generate: 'Gerar',
    regexPattern: 'Expressão regular',
    regexFlags: 'Flags',
    regexInput: 'Texto de teste',
    regexRun: 'Avaliar Regex',
    regexNoMatches: 'Nenhuma ocorrência encontrada.',
    regexMatchesCount: 'ocorrência(s)',
  },
  en: {
    howItWorks: 'How it works',
    copy: 'Copy',
    copied: 'Copied',
    qrInput: 'URL or text for QR Code',
    qrEc: 'Error correction',
    qrSize: 'Size (px)',
    qrDownloadPng: 'Download PNG',
    qrDownloadSvg: 'Download SVG',
    base64Input: 'Input',
    base64Output: 'Output',
    base64UrlSafe: 'Use Base64URL (URL and JWT safe)',
    encode: 'Encode',
    decode: 'Decode',
    uuidCount: 'Count (1–100)',
    uuidFormat: 'Format',
    generate: 'Generate',
    regexPattern: 'Regular expression',
    regexFlags: 'Flags',
    regexInput: 'Test input',
    regexRun: 'Evaluate Regex',
    regexNoMatches: 'No matches found.',
    regexMatchesCount: 'match(es)',
  },
  es: {
    howItWorks: 'Cómo funciona',
    copy: 'Copiar',
    copied: 'Copiado',
    qrInput: 'URL o texto para código QR',
    qrEc: 'Corrección de errores',
    qrSize: 'Tamaño (px)',
    qrDownloadPng: 'Descargar PNG',
    qrDownloadSvg: 'Descargar SVG',
    base64Input: 'Entrada',
    base64Output: 'Resultado',
    base64UrlSafe: 'Usar Base64URL (seguro para URLs y JWT)',
    encode: 'Codificar',
    decode: 'Decodificar',
    uuidCount: 'Cantidad (1–100)',
    uuidFormat: 'Formato',
    generate: 'Generar',
    regexPattern: 'Expresión regular',
    regexFlags: 'Flags',
    regexInput: 'Texto de prueba',
    regexRun: 'Evaluar Regex',
    regexNoMatches: 'No se encontraron coincidencias.',
    regexMatchesCount: 'coincidencia(s)',
  },
};

export function DeveloperToolPage({ slug }: { slug: DeveloperToolSlug }) {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = DEVELOPER_TOOLS_CONTENT[slug][lang];
  const ui = UI_COPY[lang];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={copy.title}
        description={copy.description}
        canonicalUrl={LABS_BASE_URL + getLabsPath(lang, slug)}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={resolveMediaUrl('labs/og-cover.webp')}
        alternates={getLabsAlternates(slug)}
      />
      <HeaderShell surface="labs" logoTo={getLabsPath(lang)} logoTitle="Yesode Labs" />
      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 max-w-5xl mx-auto w-full space-y-6">
        <Link to={getLabsPath(lang)} className="text-[var(--accent-gold)] underline">
          Yesode Labs
        </Link>
        <h1 className="text-3xl font-bold">{copy.heading}</h1>
        <p className="text-[var(--text-secondary)]">{copy.description}</p>

        {slug === 'qr-code-generator' && <QrToolWorkspace ui={ui} />}
        {slug === 'base-encoder' && <Base64ToolWorkspace ui={ui} />}
        {slug === 'uuid-generator' && <UuidToolWorkspace ui={ui} />}
        {slug === 'regex-tester' && <RegexToolWorkspace ui={ui} />}

        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <h2 className="text-xl font-semibold">{ui.howItWorks}</h2>
          <p>{copy.instructions}</p>
          <p className="text-sm text-[var(--text-secondary)]">{copy.limits}</p>
        </section>
      </main>
      <Footer surface="labs" />
    </div>
  );
}

function QrToolWorkspace({ ui }: { ui: (typeof UI_COPY)['pt'] }) {
  const [text, setText] = useState('https://yesode.com');
  const [size, setSize] = useState(256);
  const [ecLevel, setEcLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [pngUrl, setPngUrl] = useState('');
  const [svgMarkup, setSvgMarkup] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    try {
      const cfg = validateQrPayload(text, size, ecLevel);
      setError('');
      void Promise.all([
        QRCode.toDataURL(cfg.text, { width: cfg.size, errorCorrectionLevel: cfg.ecLevel, margin: 2 }),
        QRCode.toString(cfg.text, { type: 'svg', width: cfg.size, errorCorrectionLevel: cfg.ecLevel, margin: 2 }),
      ]).then(([dataUrl, svg]) => {
        if (!active) return;
        setPngUrl(dataUrl);
        setSvgMarkup(svg);
      });
    } catch (e) {
      setPngUrl('');
      setSvgMarkup('');
      setError(e instanceof Error ? e.message : 'Invalid QR input.');
    }
    return () => {
      active = false;
    };
  }, [text, size, ecLevel]);

  const downloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yesode-qr.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6 md:grid-cols-2 items-start">
      <div className="space-y-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.qrInput}</span>
          <textarea
            rows={4}
            maxLength={2048}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            <span>{ui.qrEc}</span>
            <select
              value={ecLevel}
              onChange={(e) => setEcLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-sm"
            >
              <option value="L">L (7%)</option>
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30%)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            <span>{ui.qrSize}</span>
            <input
              type="number"
              min={128}
              max={512}
              step={32}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-sm"
            />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 flex flex-col items-center gap-4">
        {pngUrl && (
          <img src={pngUrl} alt="QR Code" width={size} height={size} className="rounded bg-white p-2 max-w-full h-auto" />
        )}
        <div className="flex flex-wrap gap-2">
          {pngUrl && (
            <a
              href={pngUrl}
              download="yesode-qr.png"
              className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold hover:bg-[var(--bg-primary)]"
            >
              {ui.qrDownloadPng}
            </a>
          )}
          {svgMarkup && (
            <button
              type="button"
              onClick={downloadSvg}
              className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold hover:bg-[var(--bg-primary)]"
            >
              {ui.qrDownloadSvg}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Base64ToolWorkspace({ ui }: { ui: (typeof UI_COPY)['pt'] }) {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [urlSafe, setUrlSafe] = useState(false);
  const [error, setError] = useState('');

  const run = (mode: 'encode' | 'decode') => {
    setError('');
    try {
      setOutput(mode === 'encode' ? Base64Codec.encode(input, urlSafe) : Base64Codec.decode(input));
    } catch (e) {
      setOutput('');
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.base64Input}</span>
          <textarea
            rows={8}
            maxLength={500000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.base64Output}</span>
          <textarea
            rows={8}
            readOnly
            value={output}
            spellCheck={false}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm"
          />
        </label>
      </div>
      <label className="inline-flex items-center gap-2 text-sm">
        <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} />
        <span>{ui.base64UrlSafe}</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => run('encode')} className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold">
          {ui.encode}
        </button>
        <button type="button" onClick={() => run('decode')} className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold">
          {ui.decode}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
    </div>
  );
}

function UuidToolWorkspace({ ui }: { ui: (typeof UI_COPY)['pt'] }) {
  const [count, setCount] = useState(5);
  const [format, setFormat] = useState<UuidFormat>('uuid-v4');
  const [items, setItems] = useState<string[]>(() => UuidGenerator.generateBatch(5, 'uuid-v4'));
  const [copied, setCopied] = useState(false);

  const regenerate = () => {
    setCopied(false);
    setItems(UuidGenerator.generateBatch(Math.min(100, Math.max(1, count)), format));
  };

  const copyAll = async () => {
    await navigator.clipboard?.writeText(items.join('\n')).catch(() => undefined);
    setCopied(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.uuidFormat}</span>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as UuidFormat)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-sm"
          >
            <option value="uuid-v4">UUID v4</option>
            <option value="hex-32">Hex (128-bit)</option>
            <option value="token-base64url">Token Base64URL (192-bit)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.uuidCount}</span>
          <input
            type="number"
            min={1}
            max={100}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 text-sm"
          />
        </label>
        <button type="button" onClick={regenerate} className="rounded-lg border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-semibold">
          {ui.generate}
        </button>
        <button type="button" onClick={() => void copyAll()} className="rounded-lg border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-semibold">
          {copied ? ui.copied : ui.copy}
        </button>
      </div>
      <textarea
        readOnly
        rows={8}
        value={items.join('\n')}
        spellCheck={false}
        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm"
      />
    </div>
  );
}

function RegexToolWorkspace({ ui }: { ui: (typeof UI_COPY)['pt'] }) {
  const [pattern, setPattern] = useState('\\b[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}\\b');
  const [flags, setFlags] = useState('gi');
  const [input, setInput] = useState('Contact ops@yesode.com or dev@labs.yesode.com');
  const [matches, setMatches] = useState<RegexMatchItem[]>([]);
  const [error, setError] = useState('');

  const evaluate = () => {
    setError('');
    try {
      const res = RegexEvaluator.evaluate(pattern, flags, input);
      setMatches(res.matches);
    } catch (e) {
      setMatches([]);
      setError(e instanceof Error ? e.message : 'Invalid regular expression.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.regexPattern}</span>
          <input
            type="text"
            maxLength={500}
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 font-mono text-sm"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>{ui.regexFlags}</span>
          <input
            type="text"
            maxLength={10}
            value={flags}
            onChange={(e) => setFlags(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-2.5 font-mono text-sm"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span>{ui.regexInput}</span>
        <textarea
          rows={5}
          maxLength={50000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm"
        />
      </label>
      <button type="button" onClick={evaluate} className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-semibold">
        {ui.regexRun}
      </button>
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      <div aria-live="polite" className="space-y-2">
        <p className="text-sm font-medium">
          {matches.length} {ui.regexMatchesCount}
        </p>
        {matches.length === 0 && !error && <p className="text-sm text-[var(--text-secondary)]">{ui.regexNoMatches}</p>}
        {matches.slice(0, 25).map((m, idx) => (
          <div key={`${m.index}-${idx}`} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-xs">
            <span>@{m.index}: {m.match}</span>
            {m.groups.length > 0 && <span className="ml-3 text-[var(--text-secondary)]">groups: [{m.groups.join(', ')}]</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
