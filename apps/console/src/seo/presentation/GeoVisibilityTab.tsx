import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Sparkles } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useToast } from '@/presentation/components/ToastProvider';
import { GEO_NEUTRAL_PROMPTS, type GeoBenchmarkPrompt } from '../domain/geoPrompts';

interface GeoVisibilityCheckRow {
  id: number;
  prompt_key: string;
  prompt_text: string;
  engine: string;
  mentioned_yesode: boolean;
  cited_domain: boolean;
  brand_accurate: boolean;
  competitors_cited: string;
  sources_cited: string;
  notes: string;
  checked_at: string;
}

export const GeoVisibilityTab: React.FC = () => {
  const toast = useToast();
  const [checks, setChecks] = useState<GeoVisibilityCheckRow[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<GeoBenchmarkPrompt>(GEO_NEUTRAL_PROMPTS[0]);
  const [engine, setEngine] = useState<'chatgpt' | 'gemini' | 'perplexity' | 'google_ai' | 'claude'>('chatgpt');
  const [mentionedYesode, setMentionedYesode] = useState(false);
  const [citedDomain, setCitedDomain] = useState(false);
  const [brandAccurate, setBrandAccurate] = useState(false);
  const [competitorsCited, setCompetitorsCited] = useState('');
  const [sourcesCited, setSourcesCited] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadChecks = useCallback(async () => {
    const res = await adminFetch('/api/seo?action=geo-visibility');
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setChecks(data.checks || []);
    }
  }, []);

  useEffect(() => {
    void loadChecks();
  }, [loadChecks]);

  const handleCopyPrompt = async (prompt: GeoBenchmarkPrompt) => {
    try {
      await navigator.clipboard.writeText(prompt.prompt);
      setSelectedPrompt(prompt);
      toast.info('Prompt copiado', `${prompt.category} — cole no ChatGPT/Gemini/Perplexity e registre o resultado.`);
    } catch {
      toast.error('Falha ao copiar prompt');
    }
  };

  const handleRecordCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch('/api/seo?action=geo-visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promptKey: selectedPrompt.key,
          promptText: selectedPrompt.prompt,
          engine,
          mentionedYesode,
          citedDomain,
          brandAccurate,
          competitorsCited,
          sourcesCited,
          notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        toast.success('Benchmark GEO registrado', `${engine.toUpperCase()} · ${selectedPrompt.category}`);
        setCompetitorsCited('');
        setSourcesCited('');
        setNotes('');
        await loadChecks();
      } else {
        toast.error('Erro ao salvar benchmark GEO', data?.error);
      }
    } finally {
      setSaving(false);
    }
  };

  const total = checks.length;
  const mentionRate = total > 0 ? Math.round((checks.filter((c) => c.mentioned_yesode).length / total) * 100) : 0;
  const citationRate = total > 0 ? Math.round((checks.filter((c) => c.cited_domain).length / total) * 100) : 0;
  const accuracyRate = total > 0 ? Math.round((checks.filter((c) => c.brand_accurate).length / total) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="ys-grid-kpis">
        <div style={cardStyle}>
          <div style={labelStyle}>AI Mention Rate</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#38bdf8' }}>{mentionRate}%</div>
        </div>
        <div style={cardStyle}>
          <div style={labelStyle}>AI Citation Rate (yesode.com)</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#34d399' }}>{citationRate}%</div>
        </div>
        <div style={cardStyle}>
          <div style={labelStyle}>Brand Accuracy</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#fbbf24' }}>{accuracyRate}%</div>
        </div>
        <div style={cardStyle}>
          <div style={labelStyle}>Testes Registrados</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#f8fafc' }}>{total}</div>
        </div>
      </div>

      <div className="ys-grid-2col">
        <section style={cardStyle}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Sparkles size={16} color="#38bdf8" />
            15 Prompts Comerciais Neutros
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '420px', overflowY: 'auto' }}>
            {GEO_NEUTRAL_PROMPTS.map((p) => {
              const active = selectedPrompt.key === p.key;
              return (
                <div
                  key={p.key}
                  onClick={() => setSelectedPrompt(p)}
                  style={{
                    padding: '0.65rem 0.75rem',
                    borderRadius: '8px',
                    background: active ? 'rgba(56, 189, 248, 0.12)' : '#0b1120',
                    border: active ? '1px solid rgba(56, 189, 248, 0.45)' : '1px solid #1e293b',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#38bdf8' }}>
                      {p.category} ({p.lang.toUpperCase()})
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyPrompt(p);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.2rem 0.45rem',
                        borderRadius: '5px',
                        border: '1px solid #334155',
                        background: 'transparent',
                        color: '#cbd5e1',
                        fontSize: '0.72rem',
                        cursor: 'pointer',
                      }}
                    >
                      <Copy size={11} /> Copiar
                    </button>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#e2e8f0', lineHeight: 1.4 }}>{p.prompt}</div>
                </div>
              );
            })}
          </div>
        </section>

        <section style={cardStyle}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700 }}>
            Registrar Resultado de Visibilidade IA
          </h2>
          <form onSubmit={handleRecordCheck} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', background: '#0b1120', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #1e293b' }}>
              <strong style={{ color: '#e2e8f0' }}>{selectedPrompt.category}:</strong> {selectedPrompt.prompt}
            </div>

            <select value={engine} onChange={(e) => setEngine(e.target.value as typeof engine)} className="ys-select">
              <option value="chatgpt">ChatGPT (OpenAI)</option>
              <option value="gemini">Gemini (Google)</option>
              <option value="perplexity">Perplexity</option>
              <option value="google_ai">Google AI Overviews</option>
              <option value="claude">Claude (Anthropic)</option>
            </select>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.83rem', color: '#e2e8f0' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={mentionedYesode} onChange={(e) => setMentionedYesode(e.target.checked)} />
                Mencionou a Yesode na resposta?
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={citedDomain} onChange={(e) => setCitedDomain(e.target.checked)} />
                Citou o domínio yesode.com?
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={brandAccurate} onChange={(e) => setBrandAccurate(e.target.checked)} />
                Descreveu corretamente o posicionamento (Brand Accuracy)?
              </label>
            </div>

            <input
              value={competitorsCited}
              onChange={(e) => setCompetitorsCited(e.target.value)}
              placeholder="Concorrentes citados (Competitor Gap)"
              className="ys-input"
            />
            <input
              value={sourcesCited}
              onChange={(e) => setSourcesCited(e.target.value)}
              placeholder="Fontes externas citadas pela IA (ex: Clutch, GitHub, Dev.to)"
              className="ys-input"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observações sobre lacunas de conteúdo ou contexto..."
              rows={2}
              className="ys-input"
            />
            <button type="submit" disabled={saving} className="ys-btn ys-btn-primary">
              {saving ? 'Salvando...' : 'Salvar Benchmark GEO'}
            </button>
          </form>
        </section>
      </div>

      <section style={cardStyle}>
        <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <CheckCircle2 size={16} color="#34d399" />
          Histórico de Coletas ({checks.length})
        </h2>
        {checks.length === 0 ? (
          <div style={{ color: '#64748b', fontSize: '0.84rem' }}>
            Nenhum benchmark registrado ainda. Copie um dos 15 prompts neutros acima, execute manualmente no mecanismo de IA e registre o resultado.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {checks.map((c) => (
              <div key={c.id} style={{ padding: '0.75rem', borderRadius: '8px', background: '#0b1120', border: '1px solid #1e293b' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.84rem', color: '#f8fafc' }}>
                    {c.engine.toUpperCase()} · {c.prompt_key}
                  </strong>
                  <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                    {new Date(c.checked_at).toLocaleString('pt-BR')}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.35rem', fontSize: '0.76rem' }}>
                  <span style={{ color: c.mentioned_yesode ? '#34d399' : '#f87171' }}>
                    Menção: {c.mentioned_yesode ? 'Sim' : 'Não'}
                  </span>
                  <span style={{ color: c.cited_domain ? '#34d399' : '#94a3b8' }}>
                    Citação yesode.com: {c.cited_domain ? 'Sim' : 'Não'}
                  </span>
                  <span style={{ color: c.brand_accurate ? '#34d399' : '#fbbf24' }}>
                    Brand Accuracy: {c.brand_accurate ? 'Sim' : 'Não'}
                  </span>
                </div>
                {(c.competitors_cited || c.sources_cited) && (
                  <div style={{ fontSize: '0.76rem', color: '#cbd5e1', marginTop: '0.3rem' }}>
                    {c.competitors_cited && <span>Concorrentes: {c.competitors_cited} · </span>}
                    {c.sources_cited && <span>Fontes: {c.sources_cited}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  background: '#0f172a',
  border: '1px solid #1e293b',
  borderRadius: '12px',
  padding: '1rem',
};

const labelStyle: React.CSSProperties = {
  fontSize: '0.74rem',
  color: '#94a3b8',
  textTransform: 'uppercase',
  marginBottom: '0.2rem',
};
