# Yesode — Plano de Implementação: Dossiê de Bugs, UX e Posicionamento

> **Origem:** Dossiê de 5 páginas (`Dossie_de_bugs.docx`) cobrindo **Yesode Console (`apps/console`)**, **Yesode Site (`apps/site`)** e **UI Compartilhada (`packages/shared`)**.
> **Objetivo:** Corrigir 13 pontos críticos de bugs funcionais, feedback de erro, fluxos CRUD faltantes, diagnósticos acionáveis no Observatory e reposicionamento da Home/Header do Site para linguagem de negócio.

---

## Diagnóstico Consolidado (13 Itens do Dossiê)

| # | Área | Problema Reportado | Causa Raiz Verificada no Código | Prioridade |
|---|---|---|---|---|
| 1 | Console · `/seo` | URL Probe "pisca a tela" e não informa o que aconteceu | Erro cai em banner discreto no topo da página (fora do modal/viewport) e não fecha/feedbacka no próprio modal em `SeoRoutes.tsx` | **P0** |
| 2 | Console · Global & `/seo` | Erro opaco `"Internal Observatory error."` sem Toast | `handleObservatoryHttpError` em `apps/console/src/observatory/infrastructure/http/httpUtils.ts` mascara qualquer exceção não-DB como `"Internal Observatory error."` (inclusive em `seoApiHandler.ts` e `internalOsHandler.ts`); não existe sistema global de Toast no Console | **P0** |
| 3 | Console · Global & `/seo` | Sem seletor de idioma no Admin + tela de crawl ativo confusa e com textos em inglês | `AdminLayout.tsx` não possui seletor PT/EN/ES; mensagens de erro/status da API (ex: `"An active crawl run is already queued or running..."`) chegam em inglês sem tradução nem barra de progresso clara | **P0** |
| 4 | Console · CRM | CRM parece somente leitura / confuso ("não tem cadastro de nada?") | `CrmPage.tsx` lista abas `Leads`, `Oportunidades`, `Empresas`, `Contatos` sem CTAs explícitos de criação manual e sem explicação de fluxo/empty-state | **P1** |
| 5 | Console · Clientes | Não há como cadastrar clientes já existentes antes da implementação | `ClientsPage.tsx` apenas lista empresas já marcadas como `client`, sem modal `+ Cadastrar Cliente` direto (criando empresa com `lifecycle_stage = 'client'`, contato principal e contrato opcional) | **P1** |
| 6 | Console · Projetos | Não há formulário para cadastrar Projetos, apenas Tarefas | `ProjectsPage.tsx` possui quick-add de tarefas mas omite o fluxo `+ Novo Projeto` vinculado a um cliente | **P1** |
| 7 | Console · Reuniões | Duas telas desconectadas, tema claro fora do padrão e cadastro duplicado | `MeetingsPage.tsx` (dark) renderiza `<MeetingInvitePage />` (light/white) logo abaixo; enviar convite não registra a reunião em `internal_os.meetings` | **P1** |
| 8 | Console · Financeiro | Sem formulários para budget, aportes, pagamentos recorrentes e custos operacionais | `FinancePage.tsx` só exibe listas e liquidação de recebíveis; faltam formulários para criar receitas/aportes, despesas/custos operacionais, além de suporte a **recorrência** e **orçamentos (budgets)** | **P1** |
| 9 | Console · Observatory | Cards `DEGRADED` e `WAITING` não dizem o porquê nem o que fazer; `Yesode Labs` e `Yesode Console` travados em espera | `ServicesHealthTab.tsx` exibe apenas rótulo `Degradado` / `Aguardando primeira sondagem` sem diagnóstico acionável nem botão "Sondar Agora"; necessário verificar `healthUrl`/seed e disparo de sondagem para `yesode-labs` e `yesode-console` | **P1** |
| 10 | Console · Observatory | Bloco "Descoberta via Powered by Yesode" exibe `/pt` como rota | `AnalyticsTab.tsx` exibe `origin.discoveredRoutes` com prefixo de idioma (`/pt`) sem normalizar para a origem/página de negócio | **P1** |
| 11 | Site/Labs · Header | Botões de idioma e tema têm borda/outline e bandeira+texto; pedido: dois botões limpos (globo + tema) sem outline | `LanguageSwitcher.tsx` usa `.ys-lang-btn` com borda, bandeira e sigla; `ThemeToggle.tsx` herda estilos/focus outline indesejados | **P1** |
| 12 | Site · Home Hero | Badge `System Online — Yesode V1.0.0` não é versionamento real | `Hero.tsx` (linhas 36–44) renderiza `t('hero.status')` com `"System Online — Yesode V1.0.0"` (e `arch_meta` com `v1.0.0`) | **P1** |
| 13 | Site · Home & Navegação | Hero com texto excessivo e jargão técnico (`TypeScript, Go, Rust, Kubernetes...`); faltam abas/seções para **Time e Visão** | `Hero.tsx` expõe stack técnica na dobra principal e textos longos; não há navegação/seção dedicada para apresentar o **Time**, **Visão** e **Propósito** da Yesode | **P1** |

---

## Plano de Execução em Fases

### Fase 1 (P0) — Fundação de Feedback: Toasts Globais, Erros Acionáveis, URL Probe e Idioma no Console
**Itens atendidos:** #1, #2, #3

1. **Sistema Global de Toast no Console (`apps/console/src/ui/ToastProvider.tsx`):**
   - Criar `ToastProvider` + hook `useToast()` montado na raiz do `AdminLayout.tsx`.
   - Suportar variantes `success`, `error`, `warning`, `info`, empilhamento limpo no canto superior direito (mobile-friendly no topo), botão de fechar e auto-dismiss configurável (erros críticos ficam visíveis por mais tempo ou até fechamento).
2. **Padronização de Erros HTTP no Backend (`apps/console/src/observatory/infrastructure/http/httpUtils.ts` e `seoApiHandler.ts`):**
   - Criar classe `HttpDomainError(status, code, message, hint?)` para que erros esperados (SSRF bloqueado, DNS inválido, timeout de probe, domínio não verificado, crawl já em andamento, payload inválido) retornem HTTP `4xx` com `{ ok: false, code, error, hint }` em vez de cair no `catch` genérico `500 Internal Observatory error.`.
   - Em `handleObservatoryHttpError`, diferenciar erros de domínio, erros de DB (`503`) e erros inesperados (`500` com `requestId` e mensagem amigável sem vazar stack trace).
3. **Correção do URL Probe e Clareza do Crawl Ativo (`apps/console/src/seo/presentation/SeoRoutes.tsx`):**
   - Exibir feedback imediato dentro do modal de URL Probe (estado de carregamento, erro estruturado com `hint` e resultado resumido antes/ao concluir) + disparar Toast global em sucesso/erro.
   - Traduzir códigos de erro do SEO (`ACTIVE_CRAWL_CONFLICT`, `SSRF_BLOCKED`, `PROBE_TIMEOUT`, etc.) para o idioma selecionado no Console.
   - Destacar o estado de **Crawl em Andamento** em um painel claro com progresso/etapa atual, botão de atualizar status e opção de cancelar/inspecionar, eliminando a sensação de tela confusa.
4. **Seletor de Idioma no Console (`AdminLayout.tsx`, `MobileTopBar.tsx`, `MoreNavigation.tsx`):**
   - Adicionar seletor persistido (`localStorage`, padrão `pt`, opções `PT / EN / ES`) integrado ao `i18n` do Console para que o usuário escolha o idioma da interface administrativa.

---

### Fase 2 (P1) — Fluxos CRUD Faltantes: CRM, Clientes Legados, Projetos e Reuniões Unificadas
**Itens atendidos:** #4, #5, #6, #7

1. **CRM Acionável (`apps/console/src/crm/CrmPage.tsx`):**
   - Adicionar cabeçalho explicativo curto de cada aba (`Leads` = interessados recebidos ou cadastrados; `Empresas` = contas B2B; `Contatos` = pessoas; `Oportunidades` = negociações em andamento).
   - Implementar modais/formulários de criação manual diretamente nas abas: `+ Novo Lead`, `+ Nova Empresa`, `+ Novo Contato` e `+ Nova Oportunidade` (conectados às rotas `POST` do `internalOsHandler.ts`).
2. **Cadastro de Clientes Pré-existentes (`apps/console/src/clients/ClientsPage.tsx`):**
   - Adicionar botão `+ Cadastrar Cliente` no topo da tela e no estado vazio.
   - Criar fluxo de cadastro direto de cliente legado (Nome da Empresa, Segmento, Contato Principal — nome/e-mail/telefone — e opcionalmente Contrato/Valor mensal), gravando diretamente com `lifecycle_stage = 'client'` via `internalOsHandler.ts`.
3. **Criação de Projetos (`apps/console/src/projects/ProjectsPage.tsx`):**
   - Adicionar botão/modal `+ Novo Projeto` permitindo selecionar o Cliente (empresa cadastrada), Título do Projeto, Escopo/Descrição, Status inicial e Prazo alvo.
   - Garantir que o seletor de projetos na aba de Tarefas seja atualizado automaticamente após criar um projeto.
4. **Unificação da Tela de Reuniões (`apps/console/src/meetings/presentation/MeetingsPage.tsx` + `MeetingInvitePage.tsx`):**
   - Remover a duplicação visual/funcional entre "Registrar Reunião" e o card branco de "Yesode Meetings".
   - Construir uma **única tela unificada no tema dark (`tokens.css` / `primitives.css`)** com dois blocos harmônicos:
     1. **Agendar Reunião & Enviar Convite** (formulário unificado: título, data/hora, duração, participante/e-mail, link da sala, pauta e checkbox `"Enviar convite por e-mail (contact@yesode.com)"` marcado por padrão). Ao enviar o convite, o backend/frontend **registra automaticamente a reunião** em `internal_os.meetings` (evitando duplo cadastro).
     2. **Histórico de Reuniões & Follow-ups** (lista de reuniões agendadas/realizadas com criação rápida de tarefa de follow-up por reunião, corrigindo o estado compartilhado `followupText` para ser por reunião).

---

### Fase 3 (P1) — Financeiro Completo: Aportes, Custos Operacionais, Budgets e Recorrência
**Itens atendidos:** #8

1. **Expansão do Modelo Financeiro (`apps/console/src/finance/` + migration SQL):**
   - Verificar schema atual de `internal_os.receivables` e `internal_os.payables`.
   - Adicionar suporte a:
     - **Categoria / Tipo de Entrada:** Receita de Cliente, Aporte de Capital, Reembolso, Outros.
     - **Categoria / Tipo de Saída:** Custo Operacional (Cloud/Infra, Ferramentas/SaaS, Serviços, Impostos, Folha/Pró-labore).
     - **Recorrência:** `is_recurring`, `recurrence_interval` (`monthly` | `quarterly` | `yearly`), `recurrence_day` e ação para gerar/projetar próximos ciclos.
     - **Orçamentos (Budgets):** Nova tabela `internal_os.finance_budgets` (categoria, limite mensal/período, mês de referência) com barra de consumo real vs. orçado.
2. **Interface do Financeiro (`apps/console/src/finance/FinancePage.tsx`):**
   - Adicionar ações claras no topo: `+ Nova Entrada / Aporte`, `+ Novo Custo Operacional`, `+ Definir Budget`.
   - Adicionar filtros por tipo (Todos / Recorrentes / Aportes / Custos Operacionais) e aba/seção de **Orçamento vs. Realizado** com feedback por Toast em todas as operações.

---

### Fase 4 (P1) — Observatory Acionável & Atribuição Limpa
**Itens atendidos:** #9, #10

1. **Diagnóstico Acionável nos Cards de Serviço (`apps/console/src/observatory/presentation/monitoring/tabs/ServicesHealthTab.tsx`):**
   - Quando um serviço estiver `DEGRADED` ou `DOWN` (ex.: `Banco Remoto: Degradado` ou latência alta), exibir um bloco explícito **"Diagnóstico e Ação Recomendada"** traduzindo o motivo técnico (`failureReason`, `httpStatus`, `dbStatus`, latência > SLA) em passos práticos (ex.: *"Latência HTTP acima de 1500ms / Banco remoto degradado → Verificar cold start do Neon, conexões ativas e logs do endpoint `/api/health`"* ou *"HTTP 401 Sem Auth HMAC → Validar variável `OBSERVATORY_HMAC_SECRET` no projeto de destino"*).
   - Quando um serviço estiver `WAITING` (`Aguardando primeira sondagem`), explicar claramente o motivo (se falta `healthUrl` configurada ou se ainda não houve execução de cron) e adicionar um botão **"Sondar Agora"** individual por card (além do botão global).
2. **Investigação e Correção dos Serviços em Espera (`Yesode Labs` e `Yesode Console`):**
   - Auditar o seed/configuração de `yesode-labs` e `yesode-console` em `ObservatoryBootstrap.ts` e `RunScheduledChecksUseCase` para garantir que tenham `healthUrl` válida e participem do ciclo normal de sondagem (ou status explícito quando estáticos/sem endpoint).
3. **Limpeza da Atribuição "Powered by Yesode" (`apps/console/src/observatory/presentation/monitoring/tabs/AnalyticsTab.tsx`):**
   - Remover a exibição do prefixo de idioma (`/pt`, `/en`, `/es`) na lista de origem/descoberta. Exibir claramente **de qual site/produto o visitante veio** (ex.: `Moven`, `See You`, `Wedding`) e, se houver página de destino relevante, mostrar o nome legível da página (ex.: `Home`, `Enterprise`, `Cases`) em vez de `/pt`.

---

### Fase 5 (P1) — Site Home & Header: Linguagem de Negócio, Time/Visão e Ícones Limpos
**Itens atendidos:** #11, #12, #13

1. **Header Limpo — Globo + Tema sem Outline (`packages/shared/src/ui/LanguageSwitcher/` e `ThemeToggle/`):**
   - Substituir o botão de idioma com bandeira+sigla+borda por um botão ícone minimalista usando `Globe` (`lucide-react`), **sem borda/outline em repouso** (mantendo apenas `focus-visible` acessível para teclado), abrindo o dropdown limpo de idiomas (`Português`, `English`, `Español`).
   - Refinar o `ThemeToggle` para usar `Sun`/`Moon` (`lucide-react`) com o mesmo tamanho, estilo ghost sem borda/outline e alinhamento visual ao lado do globo.
2. **Remoção do Versionamento Falso (`apps/site/src/marketing/presentation/components/Hero/Hero.tsx` e locales `pt/en/es`):**
   - Remover completamente o badge `System Online — Yesode V1.0.0` da Home Hero (e qualquer referência `v1.0.0` fictícia em `arch_meta`).
3. **Hero de Negócio Enxuto (`Hero.tsx` e `packages/shared/src/i18n/locales/{pt,en,es}.json`):**
   - Encurtar o título e subtítulo para linguagem direta de negócio (foco em previsibilidade operacional, escala segura, redução de risco e entrega de produto — sem excesso de texto).
   - Remover a lista de tecnologias (`TypeScript · Go · Rust · Kubernetes · PostgreSQL · AWS`) da dobra principal da Home (mantendo detalhes técnicos na página `/enterprise` e no Labs).
4. **Abas/Seções para Apresentar o Time, Visão e Propósito (`apps/site`):**
   - Adicionar navegação dedicada no Header (`Sobre` / `Visão & Time`, ou página/seção estruturada com abas interativas: **Nossa Visão**, **Nosso Time**, **Como Trabalhamos**).
   - Garantir que todas as rotas/títulos respeitem rigorosamente os limites de SEO (`<title>` <= 60 chars, `<meta description>` <= 155 chars) e o teste `seo-truthfulness.test.ts` (zero biografias ou dados fictícios).

---

### Fase 6 — Verificação e Qualidade
- Executar e garantir 100% de aprovação em:
  - `pnpm run check:i18n`
  - `pnpm run lint`
  - `pnpm run typecheck`
  - `pnpm run build:apps`
  - `pnpm run test`
- Validar manualmente os fluxos críticos no Console (Toast de erro/sucesso, URL Probe, troca de idioma, cadastro em CRM/Clientes/Projetos/Reuniões/Financeiro, Observatory com diagnóstico + "Sondar Agora") e no Site (Header com globo+tema sem outline, Home sem `V1.0.0` e com linguagem de negócio + Time/Visão).

---

## Pontos para Alinhamento Antes de Executar

> [!IMPORTANT]
> Para não inventarmos informações institucionais na **Fase 5 (Time e Visão)** — e manter conformidade com nossa regra de veracidade (`seo-truthfulness.test.ts`) — confirme antes ou durante a aprovação:
> 1. **Quem compõe o Time** (nomes, cargos/papéis e breve bio de 1 linha que você quer exibir) — ou se prefere que criemos a estrutura com os papéis reais da liderança/engenharia para você preencher os nomes depois?
> 2. **Localização de Time & Visão no Site:** prefere uma **página dedicada no menu superior** (ex.: `Sobre`, com abas `Visão · Time · Cultura`) ou uma **seção com abas direto na Home** (além do link no menu)?
