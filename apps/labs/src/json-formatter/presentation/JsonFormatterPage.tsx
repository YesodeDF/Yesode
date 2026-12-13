import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Footer, HeaderShell, SeoHead } from '@yesode/shared/ui';
import { getLocaleCode, normalizeLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';
import { getLabsAlternates, getLabsPath, LABS_BASE_URL } from '../../catalog/LabsPublicRoutes';
import { JsonDocument } from '../domain/JsonDocument';
import { JSON_FORMATTER_CONTENT } from './JsonFormatterContent';

export function JsonFormatterPage() {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = JSON_FORMATTER_CONTENT[lang];
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [message, setMessage] = useState('');

  function run(action: 'format' | 'minify' | 'validate') {
    setOutput('');
    try {
      const document = JsonDocument.create(input);
      if (action === 'format') setOutput(document.format());
      if (action === 'minify') setOutput(document.minify());
      setMessage(copy.valid);
    } catch {
      setMessage(copy.invalid);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead title={copy.title} description={copy.description} canonicalUrl={LABS_BASE_URL + getLabsPath(lang, 'json-formatter')}
        lang={lang} locale={getLocaleCode(lang)} ogImage={resolveMediaUrl('labs/og-cover.webp')} alternates={getLabsAlternates('json-formatter')} />
      <HeaderShell surface="labs" logoTo={getLabsPath(lang)} logoTitle="Yesode Labs" />
      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 max-w-6xl mx-auto w-full space-y-5">
        <Link to={getLabsPath(lang)} className="text-[var(--accent-gold)] underline">Yesode Labs</Link>
        <h1 className="text-3xl font-bold">{copy.heading}</h1>
        <p>{copy.description}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-2">{copy.input}<textarea value={input} maxLength={1000000} onChange={(event) => { setInput(event.target.value); setOutput(''); setMessage(''); }} spellCheck={false} rows={12} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm" /></label>
          <label className="flex flex-col gap-2">{copy.output}<textarea value={output} readOnly spellCheck={false} rows={12} className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 font-mono text-sm" /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['format', 'minify', 'validate'] as const).map((action) => <button key={action} type="button" onClick={() => run(action)} className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 font-semibold hover:bg-[var(--surface-elevated)]">{copy[action]}</button>)}
        </div>
        <p role="status">{message}</p>
        <h2 className="text-xl font-semibold">{lang === 'pt' ? 'Como funciona' : lang === 'es' ? 'Cómo funciona' : 'How it works'}</h2>
        <p>{copy.instructions}</p><p>{copy.limits}</p>
      </main>
      <Footer surface="labs" />
    </div>
  );
}
