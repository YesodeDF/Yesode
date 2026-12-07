import type { SeoDimensionId } from './SeoDimensions.ts';

export type SeoIssueCategory =
  | 'http'
  | 'indexation'
  | 'metadata'
  | 'internationalization'
  | 'sitemap'
  | 'links'
  | 'content'
  | 'structure'
  | 'structured_data'
  | 'migration';

export type SeoIssueClassification = 'error' | 'warning' | 'opportunity';
export type SeoIssueSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface SeoIssueDefinition {
  code: string;
  category: SeoIssueCategory;
  dimension: SeoDimensionId;
  classification: SeoIssueClassification;
  defaultSeverity: SeoIssueSeverity;
  title: string;
  whyItMatters: string;
  remediationGuide: string;
}

export const SEO_ISSUE_CATALOG: readonly SeoIssueDefinition[] = [
  {
    code: 'HTTP_5XX',
    category: 'http',
    dimension: 'technical_health',
    classification: 'error',
    defaultSeverity: 'critical',
    title: 'Erro de servidor HTTP 5xx',
    whyItMatters: 'Respostas 5xx impedem indexação, degradam orçamento de rastreamento e causam perda de tráfego.',
    remediationGuide: 'Inspecionar logs do servidor/função serverless e corrigir falhas de execução ou timeout.',
  },
  {
    code: 'HTTP_4XX',
    category: 'http',
    dimension: 'technical_health',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Página retornando HTTP 4xx',
    whyItMatters: 'URLs no sitemap ou linkadas internamente retornando 404/4xx desperdiçam autoridade e geram má experiência.',
    remediationGuide: 'Remover links/sitemap para URLs extintas ou configurar redirect 301 para o destino equivalente.',
  },
  {
    code: 'SOFT_404_ON_INVALID_PATH',
    category: 'http',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'critical',
    title: 'Soft 404 (caminho inexistente retorna HTTP 200)',
    whyItMatters: 'Catch-all servindo HTTP 200 em rotas inválidas faz buscadores indexarem URLs inexistentes e desperdiça crawl budget.',
    remediationGuide: 'Remover rewrites catch-all para index.html em rotas inválidas e retornar HTTP 404 real.',
  },
  {
    code: 'UNEXPECTED_NOINDEX',
    category: 'indexation',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'critical',
    title: 'Diretiva noindex inesperada em rota pública indexável',
    whyItMatters: 'Meta robots ou X-Robots-Tag noindex remove a página do índice do Google e Bing.',
    remediationGuide: 'Remover noindex do HTML e dos cabeçalhos HTTP na rota pública ou ajustar a política da rota.',
  },
  {
    code: 'MISSING_NOINDEX_ON_PRIVATE',
    category: 'indexation',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Rota privada/restrita sem diretiva noindex',
    whyItMatters: 'Superfícies administrativas ou telas de login sem noindex podem aparecer nos resultados de busca.',
    remediationGuide: 'Aplicar X-Robots-Tag: noindex, nofollow e meta robots noindex na superfície privada.',
  },
  {
    code: 'CANONICAL_MISMATCH',
    category: 'indexation',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Canonical divergente ou inválida',
    whyItMatters: 'Canonical apontando para outra URL, idioma incorreto ou URL non-200 pode desindexar a página correta.',
    remediationGuide: 'Garantir canonical absoluta auto-referenciada (ou apontando explicitamente para a versão canônica válida 200).',
  },
  {
    code: 'ROBOTS_DISALLOW_CONFLICT',
    category: 'indexation',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Conflito entre robots.txt e sitemap/indexação',
    whyItMatters: 'URLs no sitemap bloqueadas em robots.txt impedem que crawlers leiam meta tags e canonical.',
    remediationGuide: 'Desbloquear a rota no robots.txt ou remover a URL do sitemap.xml.',
  },
  {
    code: 'MISSING_TITLE',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Tag <title> ausente ou vazia',
    whyItMatters: 'O título é um dos principais sinais contextuais para buscadores e exibição na SERP.',
    remediationGuide: 'Definir um <title> único e descritivo no HTML inicial da rota.',
  },
  {
    code: 'DUPLICATE_TITLE',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'warning',
    defaultSeverity: 'medium',
    title: 'Título duplicado entre URLs indexáveis',
    whyItMatters: 'Títulos idênticos dificultam diferenciar páginas concorrentes no mesmo domínio.',
    remediationGuide: 'Especializar cada <title> refletindo a intenção única da rota e idioma.',
  },
  {
    code: 'TITLE_TOO_LONG',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'opportunity',
    defaultSeverity: 'low',
    title: 'Heurística: título acima de 60 caracteres',
    whyItMatters: 'Embora não haja limite fixo, títulos muito longos podem sofrer truncamento visual na SERP.',
    remediationGuide: 'Avaliar síntese mantendo a palavra-chave principal nos primeiros 55–60 caracteres.',
  },
  {
    code: 'MISSING_DESCRIPTION',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'opportunity',
    defaultSeverity: 'low',
    title: 'Meta description ausente',
    whyItMatters: 'A meta description ajuda a melhorar a clareza do snippet e a taxa de cliques (CTR).',
    remediationGuide: 'Adicionar <meta name="description"> objetiva e específica para a página.',
  },
  {
    code: 'DESCRIPTION_TOO_LONG',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'opportunity',
    defaultSeverity: 'low',
    title: 'Heurística: meta description acima de 155 caracteres',
    whyItMatters: 'Descrições extensas tendem a ser truncadas visualmente dependendo do dispositivo.',
    remediationGuide: 'Condensar a mensagem principal em ~130–155 caracteres sem perder contexto.',
  },
  {
    code: 'MISSING_H1',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'warning',
    defaultSeverity: 'medium',
    title: 'Ausência de heading <h1> no conteúdo inicial',
    whyItMatters: 'Um <h1> claro no HTML inicial ajuda crawlers sem JS e leitores de tela a identificar o tópico central.',
    remediationGuide: 'Incluir exatamente um <h1> representativo dentro de <main>.',
  },
  {
    code: 'MULTIPLE_H1',
    category: 'metadata',
    dimension: 'content_relevance',
    classification: 'warning',
    defaultSeverity: 'low',
    title: 'Múltiplas tags <h1> na mesma página',
    whyItMatters: 'Múltiplos H1 podem diluir a hierarquia semântica principal da página.',
    remediationGuide: 'Manter um <h1> principal e converter títulos secundários em <h2>/<h3>.',
  },
  {
    code: 'HREFLANG_MISSING_RETURN',
    category: 'internationalization',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Hreflang sem link recíproco (return tag ausente)',
    whyItMatters: 'Buscadores ignoram anotações hreflang quando a página de destino não aponta de volta.',
    remediationGuide: 'Garantir reciprocidade completa entre todas as variantes linguísticas (pt, en, es).',
  },
  {
    code: 'MISSING_X_DEFAULT',
    category: 'internationalization',
    dimension: 'indexation_quality',
    classification: 'opportunity',
    defaultSeverity: 'low',
    title: 'Ausência de hreflang x-default (condicional)',
    whyItMatters: 'Útil em páginas multilíngues com fallback padrão de idioma para usuários não mapeados.',
    remediationGuide: 'Incluir x-default apontando para a variante de fallback ou seletor de idioma quando aplicável.',
  },
  {
    code: 'SITEMAP_NON_200_URL',
    category: 'sitemap',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'URL no sitemap.xml não retorna HTTP 200',
    whyItMatters: 'Sitemaps devem listar apenas URLs canônicas finais com status 200.',
    remediationGuide: 'Remover URLs 3xx/4xx/5xx do sitemap ou substituí-las pelos destinos canônicos finais.',
  },
  {
    code: 'INDEXABLE_URL_MISSING_FROM_SITEMAP',
    category: 'sitemap',
    dimension: 'indexation_quality',
    classification: 'warning',
    defaultSeverity: 'medium',
    title: 'URL pública indexável ausente do sitemap.xml',
    whyItMatters: 'Páginas importantes fora do sitemap têm descoberta e atualização mais lentas.',
    remediationGuide: 'Incluir a URL canônica no gerador oficial de sitemap da aplicação.',
  },
  {
    code: 'BROKEN_INTERNAL_LINK',
    category: 'links',
    dimension: 'technical_health',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Link interno quebrado (4xx/5xx)',
    whyItMatters: 'Links internos quebrados prejudicam navegação, rastreamento e distribuição de autoridade.',
    remediationGuide: 'Corrigir o componente/rota de origem ou adicionar redirect permanente 301.',
  },
  {
    code: 'ORPHAN_PAGE',
    category: 'links',
    dimension: 'indexation_quality',
    classification: 'warning',
    defaultSeverity: 'medium',
    title: 'Página órfã (sem links internos apontando)',
    whyItMatters: 'Páginas sem links internos dependem exclusivamente do sitemap e recebem pouco sinal de importância.',
    remediationGuide: 'Adicionar links internos contextuais a partir de páginas relacionadas ou navegação.',
  },
  {
    code: 'EMPTY_INITIAL_HTML',
    category: 'content',
    dimension: 'technical_health',
    classification: 'error',
    defaultSeverity: 'critical',
    title: 'HTML inicial vazio (#root sem conteúdo sem JS)',
    whyItMatters: 'Crawlers que não executam JavaScript imediatamente veem zero palavras e zero headings.',
    remediationGuide: 'Habilitar SSR/prerender estático na geração da rota.',
  },
  {
    code: 'THIN_CONTENT_SIGNAL',
    category: 'content',
    dimension: 'content_relevance',
    classification: 'warning',
    defaultSeverity: 'low',
    title: 'Sinal de conteúdo curto em <main> (< 250 palavras)',
    whyItMatters: 'Embora não exista mínimo fixo de palavras, páginas muito curtas podem não responder à intenção de busca.',
    remediationGuide: 'Revisar se a página entrega explicação, contexto e profundidade suficientes ao visitante.',
  },
  {
    code: 'DUPLICATE_MAIN_CONTENT',
    category: 'content',
    dimension: 'content_relevance',
    classification: 'warning',
    defaultSeverity: 'medium',
    title: 'Conteúdo principal (<main>) duplicado entre URLs',
    whyItMatters: 'Conteúdo idêntico em múltiplas URLs gera competição interna e desperdício de indexação.',
    remediationGuide: 'Consolidar páginas duplicadas via 301/canonical ou diferenciar o conteúdo principal.',
  },
  {
    code: 'JS_DEPENDENT_CRITICAL_CONTENT',
    category: 'content',
    dimension: 'technical_health',
    classification: 'warning',
    defaultSeverity: 'high',
    title: 'Divergência crítica entre HTML inicial e DOM renderizado',
    whyItMatters: 'Conteúdo, título, canonical ou links existentes apenas após JS atrasam ou falham a indexação.',
    remediationGuide: 'Renderizar metadados e conteúdo principal no SSR/prerender antes da hidratação.',
  },
  {
    code: 'ROOT_EMPTY_WITHOUT_REDIRECT',
    category: 'structure',
    dimension: 'indexation_quality',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'Raiz (/) sem conteúdo próprio nem redirect permanente',
    whyItMatters: 'A raiz sem redirect 301 claro nem conteúdo confunde crawlers na seleção canônica.',
    remediationGuide: 'Configurar redirect permanente 301 de / para /pt (ou servir conteúdo canônico dedicado).',
  },
  {
    code: 'INVALID_JSONLD_SYNTAX',
    category: 'structured_data',
    dimension: 'technical_health',
    classification: 'error',
    defaultSeverity: 'high',
    title: 'JSON-LD com sintaxe JSON inválida',
    whyItMatters: 'Erros de sintaxe impedem a leitura de dados estruturados Schema.org.',
    remediationGuide: 'Corrigir serialização JSON-LD no SeoHead ou template SSR.',
  },
  {
    code: 'REDIRECT_CHAIN_GT_1',
    category: 'migration',
    dimension: 'technical_health',
    classification: 'warning',
    defaultSeverity: 'medium',
    title: 'Cadeia de redirecionamento com múltiplos saltos (> 1 hop)',
    whyItMatters: 'Saltos encadeados adicionam latência e reduzem eficiência de rastreamento.',
    remediationGuide: 'Apontar o redirect inicial diretamente para a URL de destino final.',
  },
  {
    code: 'REDIRECT_LOOP',
    category: 'migration',
    dimension: 'technical_health',
    classification: 'error',
    defaultSeverity: 'critical',
    title: 'Loop de redirecionamento detectado',
    whyItMatters: 'Loops tornam a URL completamente inacessível para usuários e crawlers.',
    remediationGuide: 'Corrigir regras conflitantes em vercel.json ou roteamento da aplicação.',
  },
] as const;

export function getIssueDefinition(code: string): SeoIssueDefinition | undefined {
  return SEO_ISSUE_CATALOG.find((item) => item.code === code);
}
