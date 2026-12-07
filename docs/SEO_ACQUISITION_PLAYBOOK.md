# Yesode — Playbook de Aquisição, SEO Técnico e Atribuição

## 1. Papel das 4 Superfícies
- **`yesode.com` (Site):** autoridade institucional, serviços, cenários de arquitetura, insights e captação B2B. Indexável com `sitemap.xml` próprio (54 URLs).
- **`labs.yesode.com` (Labs):** descoberta por utilidade/produto (`pix`, `media`, `sticker`, `observatory`), cada página com `SoftwareApplication` JSON-LD, instruções, limites, privacidade e FAQ. Tráfego medido separadamente do funil B2B.
- **`console.yesode.com` (Console):** operação interna, CRM, projetos, financeiro e Observatory (`noindex`, auth server-side).
- **`portal.yesode.com` (Portal):** transparência e retenção de clientes convidados (`noindex`, auth por código de ativação + senha de aplicação).

## 2. Dicionário de Eventos e Atribuição CRM
- **Site → CRM (`/api/leads` → `/api/crm/ingest-lead`):**
  - `attribution.source` (UTM source, referrer hostname ou `direct`)
  - `attribution.medium` (`organic`, `referral`, `direct` ou UTM medium)
  - `attribution.campaign`
  - `attribution.landingRoute` (página de entrada real do lead)
- **Labs (separado do B2B):** `labs_to_site_referral` quando usuário avança de uma ferramenta para `yesode.com`.

## 3. Checklist Externo (Pós-Deploy)
1. **Google Search Console:** conectar propriedade de domínio `yesode.com` e submeter `https://yesode.com/sitemap.xml` e `https://labs.yesode.com/sitemap.xml`.
2. **Inspeção de URL (Search Console):** validar `/pt`, `/pt/enterprise`, `/pt/business` e `/pt/servicos/arquitetura-de-software` confirmando conteúdo completo no HTML inicial (SSR estático).
3. **Bing Webmaster Tools:** verificar domínio e acompanhar o relatório **AI Performance** (páginas citadas e *grounding queries*).
4. **Rotina 30/60/90 dias:** revisar mensalmente consultas sem marca, páginas com impressões e CTR baixo, leads orgânicos qualificados no CRM e amostra fixa de perguntas comerciais em assistentes de IA.
