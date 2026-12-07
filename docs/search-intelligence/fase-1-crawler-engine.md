# Fase 1 — Crawler Engine (Motor de Rastreamento Proprietário)

- **Objetivo:** Construir o motor proprietário de rastreamento HTTP (prioritário) + comparação HTML vs. DOM em amostras via Playwright isolado, apoiado em `seo_crawl_frontier` (`SKIP LOCKED`), descoberta controlável de URLs, proteção anti-SSRF completa e runtime de worker desacoplado.
- **Critério de aceite da fase:** Rastrear automaticamente `yesode.com`, `labs.yesode.com`, `console.yesode.com` e o comportamento público de `portal.yesode.com`, detectando exatamente o que um crawler lê sem JS e com JS, incluindo redirects, soft 404s, sitemap, `robots.txt` e links internos, com retomada segura após interrupção.

---

## 1. Arquitetura do Crawler & Worker Assíncrono

- **Núcleo puro em `packages/seo-core/src/extract/`** (sem DB, sem Playwright):
  - `RobotsTxtParser.ts` — parser de `User-agent`, `Disallow`, `Allow`, `Sitemap`, `Crawl-delay`.
  - `SitemapParser.ts` — XML Sitemap + Sitemap Index (recursivo com limite máximo de sitemaps/URLs).
  - `HtmlExtractor.ts` — parser HTML determinístico extraindo metadados, `canonical`, `hreflang`, `H1`/`H2`, links internos/externos, e isolando o conteúdo principal (`<main>`, com fallback para `<body>` sem `<header>/<footer/<nav>`, no mesmo padrão já validado em `scripts/verify-seo.ts`) para calcular `html_word_count` e `main_content_hash` sem ruído de header/footer compartilhados.
  - `JsonLdExtractor.ts` — extração e validação sintática de `<script type="application/ld+json">`.
  - `HtmlVsDomComparator.ts` — diff estrutural puro entre extração do HTML bruto e extração do DOM renderizado.
- **Worker Runtime em `apps/console/worker/seo/`:**
  - `FrontierRepository.ts` — operações PostgreSQL `SKIP LOCKED` em `seo_intelligence.seo_crawl_frontier`.
  - `HttpFetcher.ts` — fetch com DNS pinning (OWASP) + `SsrfUrlGuard` em cada hop + limite de bytes/MIME.
  - `ExternalLinkChecker.ts` — opcional (desligado por padrão no MVP): `HEAD` com fallback automático para `GET` (com limite de bytes) quando o servidor rejeita `HEAD`.
  - `PlaywrightRenderer.ts` — renderização opcional em contexto isolado (`page.route` bloqueando sub-recursos privados + egress proxy obrigatório para domínios externos).
  - `Soft404Probe.ts` — testa 2 caminhos sintéticos inexistentes para detectar catch-all HTTP 200.
  - `CrawlWorker.ts` — loop de lotes com lease, heartbeat, timeout por URL/run, backoff exponencial, estado terminal e cancelamento cooperativo.
  - `cli.ts` — ponto de entrada (`pnpm run seo:worker -- --run-id=<id> --once`).

---

## 2. Topologia de Execução do Worker (MVP vs. Domínios Externos)

- **Desenvolvimento e CI:** `pnpm run seo:worker -- --once` rodando localmente contra Neon ou PGlite.
- **MVP em Produção (propriedades próprias `*.yesode.com`):** `.github/workflows/seo-crawler-worker.yml` acionado via `workflow_dispatch` (a partir do Console) ou `schedule` semanal, seguindo o mesmo padrão de `.github/workflows/observatory-scheduler.yml`, com allowlist estrita de domínios próprios e credenciais mínimas (`DATABASE_URL` + `R2_*` do storage de snapshots).
- **Pré-requisito para domínios externos de clientes:** antes de rodar Playwright em domínios não confiáveis, provisionar container dedicado isolado (Fly.io Machines / Cloud Run Jobs) sem acesso à rede interna, sem segredos administrativos do Console e com **egress proxy/firewall** obrigatório.

---

## 3. Descoberta Controlável de URLs (`UrlDiscoveryPolicy`)

Para evitar loops de parâmetros, filtros combinatórios, calendários infinitos e session IDs:
- **Allowlist e Denylist de caminhos:** padrões glob/regex por propriedade (ex.: ignorar `/assets/*`, `/api/*`).
- **Política explícita de query strings:**
  - `strip_tracking` (padrão): remove `utm_*`, `fbclid`, `gclid`, `ref`, `sessionid`.
  - `ignore_all` ou `allow_specific_params`: configurável por propriedade sem eliminar URLs semanticamente diferentes.
- **Limites de resposta:** `max_response_bytes` (padrão: 5 MB HTML / 10 MB sitemap) e `allowed_content_types` (`text/html`, `application/xhtml+xml`, XML sitemap), abortando stream se excedido.
- **Deduplicação semântica:** normalização consistente (scheme, host, trailing slash, remoção de `#fragment`, query params autorizados) antes de inserir em `seo_crawl_frontier` (`ON CONFLICT (crawl_run_id, normalized_url) DO NOTHING`).

---

## 4. Fluxo de Execução de um Crawl Run (`seo_crawl_runs`)

1. **Inicialização (`queued → running`):**
   - Carregar `seo_properties` + `seo_property_route_policies` e validar autorização do domínio + `SsrfUrlGuard`.
   - Buscar `/robots.txt` e descobrir sitemaps (via `robots.txt` e `/sitemap.xml`).
   - Inserir seeds iniciais (`base_url`, URLs cadastradas e sitemap) em `seo_crawl_frontier` (`depth = 0`).
   - Executar `Soft404Probe` (2 caminhos sintéticos inexistentes) para detectar catch-all HTTP 200.
2. **Processamento em Lotes (`SKIP LOCKED`):**
   - Adquirir lote respeitando concorrência global e por host, registrando `lease_owner` e `lease_expires_at` + heartbeat ativo.
   - Verificar cancelamento cooperativo (`status = 'cancelled'`) antes de cada lote.
   - Executar `HttpFetcher` (DNS pinning + `redirect: 'manual'`, máx. 10 hops, detectando loops) + `HtmlExtractor` + `JsonLdExtractor`.
   - Quando `mode = 'http_plus_js'` (ou nas rotas selecionadas para amostra por template / HTML vazio): executar `PlaywrightRenderer` e `HtmlVsDomComparator`.
   - Enfileirar novos links internos aprovados pela `UrlDiscoveryPolicy` com `depth + 1` (respeitando `max_depth` e `max_pages`).
   - Higienizar (`SnapshotSanitizer`), comprimir (`gzip`) e gravar snapshot no R2 (`seo/prop_<propertyId>/run_<runId>/<uuid>.json.gz`), persistindo metadados em `seo_pages` e `seo_page_snapshots`.
   - Marcar item como `completed` (ou agendar retry com backoff exponencial até estado terminal `failed`).
3. **Finalização (`running → completed`):**
   - Calcular páginas órfãs (no sitemap ou inventário anterior com 0 links internos recebidos).
   - Atualizar contadores (`pages_discovered`, `pages_crawled`, `pages_failed`, `finished_at`).

---

## 5. Comportamento para Superfícies Autenticadas (ex.: `portal.yesode.com`)

- O crawler padrão avalia **exclusivamente o comportamento público** (ex.: confirmar `/login` com `noindex` e que rotas privadas redirecionam ou retornam `401/403` sem vazar conteúdo).
- Nunca injetar credenciais implícitas no crawler público. Um eventual crawl autenticado é modo separado, com autorização explícita, sessão isolada e política `authenticated + not_applicable`.

---

## 6. Plano de Testes e Critérios de Aceite da Fase 1

- **Testes de integração (`tests/integration/seo-crawler.test.ts`):**
  - Servidor HTTP local simulando:
    - Página SSR saudável vs. página SPA vazia no HTML inicial (`HtmlVsDomComparator`).
    - Duas páginas com header/footer idênticos e `<main>` distinto → `main_content_hash` diferente (sem falso positivo de duplicação).
    - Cadeia de 3 redirects (`301 → 302 → 200`), loop (`A → B → A`) e catch-all soft 404 (`Soft404Probe`).
    - Armadilha de query string (`?utm_source=...&filter=a&filter=b`) contida pela `UrlDiscoveryPolicy`.
    - Queda simulada do worker no meio do run → recuperação via `lease_expires_at` sem duplicar snapshots; tentativa de abrir 2 runs simultâneos na mesma propriedade bloqueada pelo índice único parcial.
    - Tentativa de SSRF via redirect e via sub-recurso Playwright (`iframe`/`fetch` para `127.0.0.1` / `169.254.169.254`) bloqueada.
    - Checagem externa opcional fazendo fallback `HEAD 405 → GET 200`.
- **Validação real nas 4 propriedades da Yesode:**
  - [ ] `yesode.com`: descobre as 54 URLs canônicas, valida HTML inicial sem JS e redirect `/` → `/pt`.
  - [ ] `labs.yesode.com`: descobre as 15 URLs válidas, confirma 404 real em rotas inexistentes e zero links relativos para o Site.
  - [ ] `console.yesode.com`: confirma `noindex` em HTML e cabeçalho HTTP.
  - [ ] `portal.yesode.com`: valida comportamento público sem falsos positivos.
