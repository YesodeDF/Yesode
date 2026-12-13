import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getLocaleCode, normalizeLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';
import { getLabsAlternates, getLabsPath, LABS_BASE_URL } from '../../catalog/LabsPublicRoutes';
import { JsonDocument } from '../domain/JsonDocument';
import { JSON_FORMATTER_CONTENT } from './JsonFormatterContent';
import { ErrorState, LabsShell, PrivacyNotice, StatusIndicator } from '../../ui/LabsPrimitives';

export function JsonFormatterPage() {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = JSON_FORMATTER_CONTENT[lang];
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [copied, setCopied] = useState(false);

  function run(action: 'format' | 'minify' | 'validate') {
    setOutput('');
    setCopied(false);
    try {
      const document = JsonDocument.create(input);
      if (action === 'format') setOutput(document.format());
      if (action === 'minify') setOutput(document.minify());
      setIsError(false);
      setMessage(copy.valid);
    } catch {
      setIsError(true);
      setMessage(copy.invalid);
    }
  }

  async function copyOutput() {
    if (!output) return;
    await navigator.clipboard?.writeText(output).catch(() => undefined);
    setCopied(true);
  }

  function clearAll() {
    setInput('');
    setOutput('');
    setMessage('');
    setIsError(false);
    setCopied(false);
  }

  const copyLabel = copied ? (lang === 'en' ? 'Copied' : 'Copiado') : (lang === 'en' ? 'Copy' : 'Copiar');
  const clearLabel = lang === 'en' ? 'Clear' : lang === 'es' ? 'Limpiar' : 'Limpar';

  return (
    <LabsShell
      lang={lang}
      seo={{
        title: copy.title,
        description: copy.description,
        canonicalUrl: LABS_BASE_URL + getLabsPath(lang, 'json-formatter'),
        locale: getLocaleCode(lang),
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
        alternates: getLabsAlternates('json-formatter'),
      }}
    >
      <div className="space-y-5">
        <Link to={getLabsPath(lang)} className="text-[var(--labs-link)] underline text-sm font-medium">
          ← Yesode Labs
        </Link>
        <h1 className="text-3xl font-bold">{copy.heading}</h1>
        <p className="text-[var(--labs-text-secondary)]">{copy.description}</p>
        <PrivacyNotice text={copy.limits} />

        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm font-medium">
            <span>{copy.input}</span>
            <textarea
              value={input}
              maxLength={1000000}
              onChange={(event) => {
                setInput(event.target.value);
                setOutput('');
                setMessage('');
                setIsError(false);
              }}
              spellCheck={false}
              rows={12}
              className="w-full rounded-[var(--labs-radius-md)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-3 font-mono text-sm"
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            <span>{copy.output}</span>
            <textarea
              value={output}
              readOnly
              spellCheck={false}
              rows={12}
              className="w-full rounded-[var(--labs-radius-md)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-3 font-mono text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['format', 'minify', 'validate'] as const).map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => run(action)}
              className="min-h-10 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] px-4 py-2 text-sm font-semibold hover:bg-[var(--labs-surface-muted)]"
            >
              {copy[action]}
            </button>
          ))}
          {output && (
            <button
              type="button"
              onClick={() => void copyOutput()}
              className="min-h-10 rounded-[var(--labs-radius-sm)] bg-[var(--labs-brand)] px-4 py-2 text-sm font-semibold text-[#000022]"
            >
              {copyLabel}
            </button>
          )}
          {(input || output) && (
            <button
              type="button"
              onClick={clearAll}
              className="min-h-10 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] px-4 py-2 text-sm text-[var(--labs-text-secondary)] hover:text-[var(--labs-text-primary)]"
            >
              {clearLabel}
            </button>
          )}
        </div>

        {message && (isError ? <ErrorState message={message} /> : <StatusIndicator tone="success" label={message} />)}

        <section className="pt-4 border-t border-[var(--labs-border)] space-y-2">
          <h2 className="text-xl font-semibold">{lang === 'pt' ? 'Como funciona' : lang === 'es' ? 'Cómo funciona' : 'How it works'}</h2>
          <p className="text-sm text-[var(--labs-text-secondary)]">{copy.instructions}</p>
        </section>
      </div>
    </LabsShell>
  );
}
