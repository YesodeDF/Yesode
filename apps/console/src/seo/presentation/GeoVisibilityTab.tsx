import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Download, Plus, Sparkles } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useToast } from '@/presentation/components/ToastProvider';
import {
  GEO_ENGINE_SURFACES,
  GEO_SURFACE_LABELS,
  type GeoCohortMetrics,
  type GeoCollectionStatus,
  type GeoEngineSurface,
} from '../domain/geoBenchmark';
import type { SeoPropertySummary } from './seoApiClient';

interface GeoRunSummary {
  id: number;
  propertyId: number;
  propertyName: string;
  title: string;
  status: string;
  market: string;
  locale: string;
  expectedObservations: number;
  completedObservations: number;
  startedAt: string;
}

interface GeoPromptDef {
  id: number;
  promptKey: string;
  version: number;
  category: string;
  language: string;
  promptText: string;
}

interface GeoObsItem {
  id: number;
  promptDefinitionId: number;
  engineSurface: GeoEngineSurface;
  modelVersion: string | null;
  collectionStatus: GeoCollectionStatus;
  mentionedBrand: boolean;
  citedDomain: boolean;
  brandAccurate: boolean;
  mentionPosition: number | null;
  answerSummary: string;
  competitors: string[];
  sources: Array<{ url: string; domain: string }>;
}

interface GeoVisibilityTabProps {
  properties: SeoPropertySummary[];
}

export const GeoVisibilityTab: React.FC<GeoVisibilityTabProps> = ({ properties }) => {
  const toast = useToast();
  const [selectedPropertyId, setSelectedPropertyId] = useState<number | ''>(
    properties[0]?.id ?? '',
  );
  const [runs, setRuns] = useState<GeoRunSummary[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [prompts, setPrompts] = useState<GeoPromptDef[]>([]);
  const [observations, setObservations] = useState<GeoObsItem[]>([]);
  const [metrics, setMetrics] = useState<GeoCohortMetrics | null>(null);
  const [creatingRun, setCreatingRun] = useState(false);

  // Active cell editor state
  const [activeCell, setActiveCell] = useState<{
    promptId: number;
    surface: GeoEngineSurface;
  } | null>(null);
  const [collectionStatus, setCollectionStatus] = useState<GeoCollectionStatus>('collected');
  const [modelVersion, setModelVersion] = useState('');
  const [mentionedBrand, setMentionedBrand] = useState(false);
  const [citedDomain, setCitedDomain] = useState(false);
  const [brandAccurate, setBrandAccurate] = useState(false);
  const [mentionPosition, setMentionPosition] = useState('');
  const [competitorsText, setCompetitorsText] = useState('');
  const [sourceUrlsText, setSourceUrlsText] = useState('');
  const [answerSummary, setAnswerSummary] = useState('');
  const [savingObs, setSavingObs] = useState(false);

  useEffect(() => {
    if (selectedPropertyId === '' && properties.length > 0) {
      setSelectedPropertyId(properties[0].id);
    }
  }, [properties, selectedPropertyId]);

  const loadRuns = useCallback(async () => {
    if (!selectedPropertyId) return;
    const res = await adminFetch(`/api/seo?action=geo-runs&propertyId=${selectedPropertyId}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      const list = (data.runs || []) as GeoRunSummary[];
      setRuns(list);
      setSelectedRunId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null));
    }
  }, [selectedPropertyId]);

  const loadRunDetail = useCallback(async (runId: number) => {
    const res = await adminFetch(`/api/seo?action=geo-run-detail&runId=${runId}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setPrompts(data.prompts || []);
      setObservations(data.observations || []);
      setMetrics(data.metrics || null);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  useEffect(() => {
    if (selectedRunId) {
      void loadRunDetail(selectedRunId);
    } else {
      setPrompts([]);
      setObservations([]);
      setMetrics(null);
    }
  }, [selectedRunId, loadRunDetail]);

  const obsMap = useMemo(() => {
    const m = new Map<string, GeoObsItem>();
    for (const o of observations) {
      m.set(`${o.promptDefinitionId}:${o.engineSurface}`, o);
    }
    return m;
  }, [observations]);

  const handleCreateRun = async () => {
    if (!selectedPropertyId) return;
    setCreatingRun(true);
    try {
      const res = await adminFetch('/api/seo?action=geo-runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: Number(selectedPropertyId) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data.run) {
        toast.success('Rodada GEO criada', `Matriz ${data.run.expectedObservations} células pronta.`);
        await loadRuns();
        setSelectedRunId(data.run.id);
      } else {
        toast.error('Erro ao criar rodada GEO', data?.error);
      }
    } finally {
      setCreatingRun(false);
    }
  };

  const selectCell = (promptId: number, surface: GeoEngineSurface) => {
    setActiveCell({ promptId, surface });
    const existing = obsMap.get(`${promptId}:${surface}`);
    if (existing) {
      setCollectionStatus(existing.collectionStatus === 'pending' ? 'collected' : existing.collectionStatus);
      setModelVersion(existing.modelVersion || '');
      setMentionedBrand(existing.mentionedBrand);
      setCitedDomain(existing.citedDomain);
      setBrandAccurate(existing.brandAccurate);
      setMentionPosition(existing.mentionPosition != null ? String(existing.mentionPosition) : '');
      setCompetitorsText(existing.competitors.join(', '));
      setSourceUrlsText(existing.sources.map((s) => s.url).join('\n'));
      setAnswerSummary(existing.answerSummary || '');
    } else {
      setCollectionStatus('collected');
      setModelVersion('');
      setMentionedBrand(false);
      setCitedDomain(false);
      setBrandAccurate(false);
      setMentionPosition('');
      setCompetitorsText('');
      setSourceUrlsText('');
      setAnswerSummary('');
    }
  };

  const handleCopyPrompt = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.info('Prompt copiado para a área de transferência');
    } catch {
      toast.error('Não foi possível copiar o prompt');
    }
  };

  const handleSaveObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRunId || !activeCell) return;
    setSavingObs(true);
    try {
      const res = await adminFetch('/api/seo?action=geo-observation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: selectedRunId,
          promptDefinitionId: activeCell.promptId,
          engineSurface: activeCell.surface,
          collectionStatus,
          modelVersion: modelVersion || undefined,
          mentionedBrand,
          citedDomain,
          brandAccurate,
          mentionPosition: mentionPosition ? Number(mentionPosition) : null,
          answerSummary,
          competitors: competitorsText.split(',').map((s) => s.trim()).filter(Boolean),
          sourceUrls: sourceUrlsText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        toast.success('Observação GEO salva', `${GEO_SURFACE_LABELS[activeCell.surface]} atualizada.`);
        await loadRunDetail(selectedRunId);
        await loadRuns();
      } else {
        toast.error('Erro ao salvar observação', data?.error);
      }
    } finally {
      setSavingObs(false);
    }
  };

  const activePrompt = prompts.find((p) => p.id === activeCell?.promptId) || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select
            aria-label="Propriedade GEO"
            value={selectedPropertyId}
            onChange={(e) => {
              setSelectedPropertyId(Number(e.target.value) || '');
              setSelectedRunId(null);
              setActiveCell(null);
            }}
            className="ys-select"
            style={{ width: 'auto' }}
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.baseUrl})
              </option>
            ))}
          </select>

          <select
            aria-label="Rodada GEO"
            value={selectedRunId || ''}
            onChange={(e) => {
              setSelectedRunId(Number(e.target.value) || null);
              setActiveCell(null);
            }}
            className="ys-select"
            style={{ width: 'auto' }}
          >
            {runs.length === 0 ? (
              <option value="">Nenhuma rodada criada</option>
            ) : (
              runs.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.id} · {r.title} ({r.completedObservations}/{r.expectedObservations})
                </option>
              ))
            )}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {selectedRunId && (
            <a
              href={`/api/seo?action=geo-run-export&runId=${selectedRunId}&format=csv`}
              className="ys-btn"
              style={{ textDecoration: 'none' }}
            >
              <Download size={14} /> CSV
            </a>
          )}
          <button
            type="button"
            disabled={!selectedPropertyId || creatingRun}
            onClick={() => void handleCreateRun()}
            className="ys-btn ys-btn-primary"
          >
            <Plus size={14} /> {creatingRun ? 'Criando...' : 'Nova Rodada GEO (15 × 6)'}
          </button>
        </div>
      </div>

      {metrics && (
        <div className="ys-grid-kpis">
          <div style={cardStyle}>
            <div style={labelStyle}>Cobertura da Rodada</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {metrics.coveragePct}%
            </div>
            <div style={subLabelStyle}>
              {metrics.completedObservations}/{metrics.expectedObservations} células ({metrics.validCollected} válidas)
            </div>
          </div>
          <div style={cardStyle}>
            <div style={labelStyle}>Mention Rate</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
              {metrics.mentionRatePct}%
            </div>
            <div style={subLabelStyle}>
              {metrics.mentionedCount} de {metrics.validCollected} respostas válidas
            </div>
          </div>
          <div style={cardStyle}>
            <div style={labelStyle}>Citation Rate</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-success)' }}>
              {metrics.citationRatePct}%
            </div>
            <div style={subLabelStyle}>
              {metrics.citedCount} de {metrics.validCollected} citações de domínio
            </div>
          </div>
          <div style={cardStyle}>
            <div style={labelStyle}>Brand Accuracy</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#b45309' }}>
              {metrics.brandAccuracyPct}%
            </div>
            <div style={subLabelStyle}>
              {metrics.accurateCount} de {metrics.mentionedCount} menções precisas
            </div>
          </div>
          <div style={cardStyle}>
            <div style={labelStyle}>Share of Voice</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#c084fc' }}>
              {metrics.shareOfVoicePct}%
            </div>
            <div style={subLabelStyle}>
              vs. {metrics.competitorMentionsCount} menções concorrentes
            </div>
          </div>
        </div>
      )}

      {!selectedRunId ? (
        <div style={cardStyle}>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
            Benchmark GEO Multi-Propriedade (Manual-First)
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Crie uma rodada para a propriedade selecionada acima para gerar a matriz de 15 prompts × 6 superfícies (ChatGPT, Gemini, Perplexity, Claude, Google AI Overviews e Google AI Mode) sem mistura de dados entre empresas.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section style={cardStyle}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Sparkles size={16} color="var(--accent-primary)" />
              Matriz de Cobertura (15 Prompts × 6 Superfícies)
            </h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '0.5rem' }}>Prompt</th>
                    {GEO_ENGINE_SURFACES.map((s) => (
                      <th key={s} style={{ padding: '0.5rem', textAlign: 'center' }}>
                        {GEO_SURFACE_LABELS[s]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {prompts.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.55rem', minWidth: '240px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {p.category} ({p.language.toUpperCase()})
                        </div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem', marginTop: '0.15rem' }}>
                          {p.promptText}
                        </div>
                      </td>
                      {GEO_ENGINE_SURFACES.map((s) => {
                        const cell = obsMap.get(`${p.id}:${s}`);
                        const isSelected = activeCell?.promptId === p.id && activeCell?.surface === s;
                        const status = cell?.collectionStatus || 'pending';
                        let label = 'Pendente';
                        let color = 'var(--text-muted)';
                        let bg = 'var(--bg-elevated)';
                        if (status === 'collected') {
                          if (cell?.citedDomain) {
                            label = 'Citada';
                            color = 'var(--color-success)';
                            bg = 'rgba(52, 211, 153, 0.14)';
                          } else if (cell?.mentionedBrand) {
                            label = 'Mencionada';
                            color = 'var(--accent-primary)';
                            bg = 'var(--accent-primary-bg)';
                          } else {
                            label = 'Sem menção';
                            color = 'var(--text-secondary)';
                            bg = 'rgba(148, 163, 184, 0.12)';
                          }
                        } else if (status === 'no_answer') {
                          label = 'Sem resp.';
                          color = '#b45309';
                          bg = 'rgba(251, 191, 36, 0.12)';
                        } else if (status === 'error' || status === 'unavailable') {
                          label = 'Erro/N/D';
                          color = 'var(--color-danger)';
                          bg = 'rgba(248, 113, 113, 0.12)';
                        }
                        return (
                          <td key={s} style={{ padding: '0.35rem', textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => selectCell(p.id, s)}
                              style={{
                                width: '100%',
                                minWidth: '88px',
                                padding: '0.38rem 0.45rem',
                                borderRadius: '6px',
                                border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                                background: bg,
                                color,
                                fontWeight: 600,
                                fontSize: '0.72rem',
                                cursor: 'pointer',
                              }}
                            >
                              {label}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {activeCell && activePrompt && (
            <section style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-primary)' }}>
                    Coleta: {activePrompt.category} · {GEO_SURFACE_LABELS[activeCell.surface]}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    {activePrompt.promptText}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(activePrompt.promptText)}
                  className="ys-btn"
                >
                  <Copy size={13} /> Copiar Prompt
                </button>
              </div>

              <form onSubmit={handleSaveObservation} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
                  <select
                    value={collectionStatus}
                    onChange={(e) => setCollectionStatus(e.target.value as GeoCollectionStatus)}
                    className="ys-select"
                  >
                    <option value="collected">Coletada (resposta recebida)</option>
                    <option value="no_answer">Sem resposta útil</option>
                    <option value="error">Erro na coleta</option>
                    <option value="unavailable">Superfície indisponível</option>
                    <option value="pending">Pendente</option>
                  </select>
                  <input
                    value={modelVersion}
                    onChange={(e) => setModelVersion(e.target.value)}
                    placeholder="Versão/modelo (ex: GPT-4o, Gemini 2.5)"
                    className="ys-input"
                  />
                  <input
                    type="number"
                    min="1"
                    value={mentionPosition}
                    onChange={(e) => setMentionPosition(e.target.value)}
                    placeholder="Posição da menção (1, 2, 3...)"
                    className="ys-input"
                  />
                </div>

                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={mentionedBrand} onChange={(e) => setMentionedBrand(e.target.checked)} />
                    Mencionou a marca?
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={citedDomain} onChange={(e) => setCitedDomain(e.target.checked)} />
                    Citou o domínio?
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={brandAccurate} onChange={(e) => setBrandAccurate(e.target.checked)} />
                    Descrição da marca correta?
                  </label>
                </div>

                <input
                  value={competitorsText}
                  onChange={(e) => setCompetitorsText(e.target.value)}
                  placeholder="Concorrentes citados (separados por vírgula)"
                  className="ys-input"
                />
                <textarea
                  value={sourceUrlsText}
                  onChange={(e) => setSourceUrlsText(e.target.value)}
                  placeholder="URLs das fontes citadas (uma por linha, ex: https://yesode.com/pt/sobre)"
                  rows={2}
                  className="ys-input"
                />
                <textarea
                  value={answerSummary}
                  onChange={(e) => setAnswerSummary(e.target.value)}
                  placeholder="Resumo fiel da resposta ou evidência observada..."
                  rows={2}
                  className="ys-input"
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button type="button" onClick={() => setActiveCell(null)} className="ys-btn">
                    Fechar
                  </button>
                  <button type="submit" disabled={savingObs} className="ys-btn ys-btn-primary">
                    {savingObs ? 'Salvando...' : 'Salvar Célula'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '12px',
  padding: '1rem',
};

const labelStyle: React.CSSProperties = {
  fontSize: '0.74rem',
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  marginBottom: '0.2rem',
};

const subLabelStyle: React.CSSProperties = {
  fontSize: '0.73rem',
  color: 'var(--text-muted)',
  marginTop: '0.2rem',
};
