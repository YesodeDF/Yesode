# Plano de Implementação e Operação de SEO — Yesode

**Referência:** Auditoria OpenSEO (`yesode.com` — 39 páginas rastreadas) + [yesode-plano-seo-completo.md](../yesode-plano-seo-completo.md) + PR #11 (`origin/seo/metadata-relevance-2026-11-29`).

---

## 1. Resumo do Diagnóstico

| Indicador da Auditoria | Causa Identificada no Repositório | Status |
|---|---|---|
| **39 páginas rastreadas** | 13 rotas × 3 idiomas (`pt`, `en`, `es`): Home, Enterprise, Business, Cases, 3 Serviços, Hub Tools, 3 Ferramentas, Privacidade, Termos | Mapeado em `public/sitemap.xml` |
| **6 ocorrências de conteúdo duplicado** | O Hub de ferramentas (`/pt/ferramentas`, `/en/tools`, `/es/herramientas`) renderizava o mesmo `<h1>`, descrição, workspace e guias/FAQs da página do Gerador QR Pix (3 pares = 6 URLs) | **Corrigido no código** |
| **33 problemas de hierarquia de headings** | `Footer.tsx` usava `<h4>` após `<h2>` nas 21 páginas comerciais; `FreeToolsPage.tsx` e os 3 workspaces tinham saltos `h1 -> h3` e `h2 -> h5` nas 12 páginas de ferramentas | **Corrigido no código** |
| **PR #11 (draft)** | Refinamentos de `title` e `description` em PT, EN e ES (`252a8ea`, `de3a8b6`, `0c83c60`). A branch original estava defasada em relação à `main` | **Aplicado com segurança na `main`** |
| **Google Search Console desconectado** | Sem verificação ativa e sem sitemap submetido, impedindo linha de base real de impressões, cliques, CTR e cobertura | **Pendente de ação operacional** (suporte técnico pronto) |
| **Perfil de backlinks** | Necessidade de auditar domínios referentes e construir autoridade externa B2B | **Planejado (Fase 3)** |

---

## 2. Fase 1 — Executada no Código (Pronta para Deploy)

1. **Metadados PT/EN/ES do PR #11 aplicados na `main`:**
   - Atualizados títulos e descrições de `seo`, `enterprise_page`, `business_page`, `cases_page` e `tools.seo` em `src/shared/i18n/locales/pt.json`, `en.json` e `es.json`, sem regredir commits recentes de `api/` e `observatory/`.
   - `index.html` sincronizado com os novos meta tags padrão em português.
2. **Eliminação das 6 duplicatas (Hub Tools vs QR Pix):**
   - `src/modules/free-tools/presentation/FreeToolsPage.tsx`: o Hub (`/pt/ferramentas`, `/en/tools`, `/es/herramientas`) agora renderiza um catálogo próprio com 3 cards descritivos, links rastreáveis (`<Link>`) e JSON-LD `CollectionPage` + `ItemList`, sem duplicar o workspace e os guias do QR Pix.
   - Cada ferramenta (`qr`, `media`, `sticker`) passou a ter `<h1>` e subtítulo únicos via `tools.pages.{qr,media,sticker}`.
   - Adicionado bloco discreto de conexão institucional (`Desenvolvido pela Yesode`) apontando para `Enterprise` e `Business`.
3. **Correção dos 33 problemas de hierarquia de headings:**
   - `Footer.tsx`: título de coluna alterado de `<h4>` para `<p className="ys-footer-col-title">`.
   - `QrGeneratorWorkspace.tsx`, `MediaDownloaderWorkspace.tsx` e `WhatsAppStickerWorkspace.tsx`: títulos principais ajustados para `<h2>` e subtítulos/prévias para `<h3>`.
   - `FreeToolsPage.tsx`: itens de confiança alterados de `<h5>` para `<h2 className="ys-trust-title">`.
4. **Prerender, `robots.txt`, `llms.txt` e Auditoria Automatizada:**
   - `scripts/prerender.ts`: adicionado suporte de fallback estático para rotas de serviço (`/servicos/*`, `/services/*`, `/servicios/*`) e resumo exclusivo do Hub Tools.
   - `public/robots.txt` e `public/llms.txt`: incluídas as rotas de serviços dedicados.
   - `scripts/verify-seo.ts` (`pnpm run verify:seo`): valida em todas as 39 páginas geradas em `dist/` a existência de 1 `<h1>`, unicidade de `<title>` / `<meta name="description">` / `<h1>`, canonical autorreferente, `hreflang`, JSON-LD válido, zero saltos de heading e zero conteúdo duplicado.
5. **Suporte à verificação do Google Search Console:**
   - `vite.config.ts`: injeta `<meta name="google-site-verification" content="..." />` no build quando a variável de ambiente `VITE_GSC_VERIFICATION` está configurada.

---

## 3. Fase 2 — Conexão do Google Search Console e Linha de Base (Ação Imediata)

1. **Verificação da propriedade no GSC:**
   - **Opção recomendada (Domínio completo `yesode.com`):** criar registro DNS `TXT` fornecido pelo Google Search Console no provedor de DNS do domínio. Cobre `https://`, `www.`, `yesode.com.br` e subdomínios.
   - **Opção alternativa (Prefixo de URL `https://yesode.com`):** definir `VITE_GSC_VERIFICATION=<token>` nas variáveis de ambiente da Vercel (Production) e fazer redeploy; a tag meta será injetada automaticamente no HTML.
2. **Submissão e checagem de rastreamento:**
   - Submeter `https://yesode.com/sitemap.xml` no Google Search Console e no Bing Webmaster Tools.
   - Executar **Inspeção de URL** e confirmar código HTTP `200`, canonical selecionada pelo Google e renderização completa para:
     - `/pt`, `/en`, `/es`
     - `/pt/enterprise`, `/pt/business`, `/pt/cases`
     - `/pt/servicos/modernizacao-de-sistemas`, `/pt/servicos/integracao-erp-crm`, `/pt/servicos/automacao-processos-ia`
     - `/pt/ferramentas`, `/pt/ferramentas/gerador-qr-code-pix`
   - Confirmar que `/home` e `/home/` e o domínio `yesode.com.br` respondem com redirect permanente `301/308` conforme `vercel.json`.
3. **Painel de linha de base (primeiros 30 dias):**
   - Consolidar em planilha/BI semanal por diretório (`/pt/`, `/en/`, `/es/`, `/servicos/`, `/ferramentas/`):
     - URLs indexadas vs excluídas (`Rastreada, mas não indexada`, `Duplicata`, `Canonical escolhida pelo Google`).
     - Impressões, cliques, CTR e posição média por página e por consulta.
     - Taxa de conversão orgânica (cliques em CTA / envios de formulário B2B em `LeadCaptureSection`) separando tráfego B2B de tráfego utilitário do Yesode Labs.

---

## 4. Fase 3 — Investigação de Backlinks e Autoridade Externa

### 4.1 Auditoria do Perfil Atual de Backlinks
1. Exportar a lista completa de **Links externos / Principais sites com links** no Google Search Console (após coleta inicial) e cruzar com ferramenta de backlinks (Ahrefs / Semrush / Majestic).
2. Classificar cada domínio referente em:
   - **Editorial / Relevante:** portais de tecnologia, GitHub, diretórios B2B legítimos, artigos, parceiros.
   - **Agregador neutro / Scraper:** diretórios automáticos de baixa qualidade (normalmente ignorados automaticamente pelo Google).
   - **Spam / Risco:** links pagos não solicitados, redes de PBN, âncoras suspeitas de nichos irrelevantes.
3. **Regra para Disavow:** o Google recomenda **não** usar o arquivo `disavow` preventivamente para links irrelevantes comuns. Só rejeitar domínios se houver padrão claro de spam artificial com risco ou notificação de ação manual no GSC.

### 4.2 Plano de Conquista de Autoridade Externa (Foco B2B + Labs)
- **Ativos citáveis de engenharia (Linkbait técnico):** publicar estudos de arquitetura, benchmarks reproduzíveis e checklists abertos (ex.: migração incremental Strangler Fig, integração idempotente ERP/CRM, observabilidade DORA/OpenTelemetry).
- **Ecossistema Open Source (`github.com/YesodeDF`):** documentar bibliotecas/utilitários reais ou especificações técnicas (ex.: validação EMV/CRC16 Pix) com README claro apontando para a documentação na Yesode.
- **Presença em perfis e diretórios B2B verificados:** manter consistência de marca (NAP/descrição/links) no LinkedIn, Clutch, GoodFirms, Crunchbase e associações regionais de tecnologia.
- **Co-marketing técnico e guest posts:** contribuições técnicas assinadas pelos engenheiros da Yesode em comunidades de engenharia de software, DevOps e arquitetura no Brasil e LATAM.
- **Alavancagem ética do Yesode Labs:** monitorar menções espontâneas às ferramentas gratuitas (Pix EMV, Stickers, Downloader) e responder com guias técnicos sem inserir pop-ups ou banners invasivos.

---

## 5. Fase 4 — Expansão de Conteúdo Técnico e Diferenciação Comercial (Executada no Código)

1. **Novas páginas comerciais de serviço (implementadas nos 3 idiomas):**
   - `/pt/servicos/arquitetura-de-software` (`en/services/software-architecture`, `es/servicios/arquitectura-de-software`)
   - `/pt/servicos/software-sob-medida` (`en/services/custom-software`, `es/servicios/software-a-medida`)
   - `/pt/servicos/devops-observabilidade` (`en/services/devops-observability`, `es/servicios/devops-observabilidad`)
2. **Cluster de conteúdo técnico (`/pt/insights`, `/en/insights`, `/es/insights`):**
   - Criado `src/modules/marketing/presentation/pages/Insights/InsightsPage.tsx` com Hub (`CollectionPage` + `ItemList`) e 5 páginas individuais de guias técnicos (`TechArticle`), critérios de decisão, trade-offs, checklist de execução e links internos para os serviços correspondentes.
   - `CasesPage.tsx` e `Footer.tsx` atualizados com links rastreáveis para o Hub e os artigos individuais.
3. **Revisão contínua no pipeline:**
   - `pnpm run verify:seo` integrado ao script `build` em `package.json`, validando automaticamente todas as **66 URLs indexáveis** em cada build.
