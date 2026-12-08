# Yesode — Revisão Arquitetural e Plano de Refatoração

**Repositório:** `YesodeDF/Yesode`  
**Branch revisada:** `main`  
**HEAD consultado:** `a314576831e0ab217a29f7a5d5bc3d33bd9c8df1`  
**Data da revisão:** 08/12/2026  
**Foco:** Screaming Architecture, DDD, SOLID, Clean Architecture, domínios ricos e manutenibilidade do monorepo.

---

## 1. Parecer executivo

O repositório não precisa de uma reescrita. Ele precisa de uma **refatoração estrutural e progressiva**, começando pelos fluxos que carregam invariantes e consistência transacional.

A separação física das quatro aplicações está relativamente clara:

- `apps/site`: aquisição, conteúdo institucional e captação de leads.
- `apps/labs`: ferramentas públicas e demonstrações técnicas.
- `apps/console`: operação interna, CRM, financeiro, projetos, Observatory e Search Intelligence.
- `apps/portal`: experiência autenticada do cliente.

O problema está no interior dessas aplicações. A qualidade arquitetural varia bastante entre os módulos. Leads e Labs já têm alguns elementos de domínio explícito; Observatory possui serviços de domínio e portas; mas boa parte do Console e do Portal ainda é organizada como CRUD por pasta, com repositórios que também executam casos de uso e handlers que coordenam vários contextos.

**O maior problema não é a quantidade de arquivos grandes. É a localização das regras e das fronteiras de consistência.** Há operações comerciais e financeiras com várias escritas no banco, mas a abstração de persistência disponível expõe apenas `query()`, sem uma unidade de trabalho transacional. Isso é mais perigoso do que qualquer componente React de 40 KB.

Minha recomendação é manter o monorepo e os quatro deploys independentes. Não introduzir microserviços, event bus, framework de DDD ou uma camada genérica de abstração em todos os módulos. Primeiro, criar fronteiras internas reais, modelar invariantes de negócio e garantir atomicidade. Depois, migrar os módulos gradualmente.

## 2. Escopo e limitações da revisão

A revisão foi feita por inspeção estática do HEAD informado, incluindo árvore do repositório, README, manifests, configurações, handlers, repositories, serviços, modelos, adaptadores, workflows e testes.

O inventário consultado contém cerca de 230 arquivos TypeScript/TSX. O Console concentra a maior parte da complexidade interna. Os maiores arquivos-fonte incluem:

| Arquivo | Tamanho aproximado | Sinal arquitetural a investigar |
|---|---:|---|
| `apps/console/src/observatory/infrastructure/db/NeonHttpPostgresAdapter.ts` | 64 KB | Adaptador de persistência muito amplo |
| `apps/console/src/seo/presentation/SeoRoutes.tsx` | 46 KB | Página/rota que concentra múltiplas experiências |
| `apps/console/src/observatory/infrastructure/db/InMemoryObservatoryStorageAdapter.ts` | 34 KB | Adaptador de teste muito amplo |
| `apps/console/src/seo/infrastructure/http/seoApiHandler.ts` | 34 KB | Handler com muitas responsabilidades de API |
| `apps/labs/src/catalog/LabsRoutes.tsx` | 30 KB | Rotas, conteúdo e apresentação concentrados |
| `apps/console/src/crm/CrmRepository.ts` | 29 KB | Persistência misturada com fluxo de negócio |
| `apps/console/src/internal-os/internalOsHandler.ts` | 25 KB | Dispatcher de múltiplos domínios |
| `apps/console/src/finance/FinanceRepository.ts` | 18 KB | Persistência misturada com regras financeiras |
| `apps/console/src/observatory/application/RunScheduledChecksUseCase.ts` | 18 KB | Caso de uso com muita coordenação e dependência concreta |

Tamanho é um indicador para investigação, não prova automática de violação. Um arquivo grande pode ser uma tabela de configuração ou um adaptador coeso; a refatoração deve seguir responsabilidades e dependências, não metas arbitrárias de linhas.

**Não executei `pnpm lint`, `pnpm test`, `pnpm typecheck` nem builds locais nesta revisão.** Portanto, este documento registra achados estáticos; não declara que a branch está compilando ou falhando. Também não presume que os artefatos gerados sejam descartáveis: os bundles em `apps/*/api` fazem parte da estratégia atual de deploy e só devem mudar depois de um teste real de empacotamento e Preview.

---

## 3. Diagnóstico por gravidade

### A0 — Falta uma fronteira transacional para operações de negócio

**Prioridade: P0 — corrigir antes de ampliar CRM/Financeiro.**

`apps/console/src/internal-os/InternalOsDb.ts` define `InternalSqlRunner` com apenas:

```ts
export interface InternalSqlRunner {
  query: (sql: string, params?: unknown[]) => Promise<SqlRow[]>;
}
```

Não há uma abstração explícita de `UnitOfWork`/transação para os casos de uso que realizam várias escritas relacionadas.

Exemplos encontrados:

- `FinanceRepository.settleReceivable()` cria uma transação financeira, atualiza o contas a receber e registra auditoria.
- `FinanceRepository.reverseTransaction()` cria um estorno, atualiza o recebível ou pagável relacionado e registra auditoria.
- `CrmRepository.createOpportunity()` cria oportunidade, grava histórico de estágio, converte o lead e registra auditoria.
- `ClientsRepository.convertWonOpportunityToClient()` altera oportunidade, altera ciclo de vida da empresa, cria contrato, pode criar projeto e registra auditoria.

Esses passos formam uma única operação de negócio. Se o terceiro ou quarto comando falhar, os anteriores podem permanecer gravados. Além disso, fluxos como `moveOpportunityStage()` fazem leitura e escrita separadas sem uma política de concorrência explícita.

**Correção proposta**

Introduzir uma porta transacional mínima:

```ts
export interface SqlExecutor {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
}

export interface UnitOfWork {
  execute<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}
```

A implementação concreta deve usar o mecanismo transacional suportado pelo adaptador Neon utilizado em produção. A regra de negócio não deve conhecer Neon, PGlite ou o cliente SQL.

Toda operação com múltiplas escritas que representam uma única mudança de negócio deve rodar em uma unidade de trabalho. Auditoria transacional deve ser gravada na mesma transação; efeitos externos, como e-mail, devem ser disparados após o commit ou via outbox.

**Critério de aceite:** testes de integração provocam falha depois da primeira escrita e comprovam rollback integral; testes concorrentes não permitem liquidação duplicada, saldo negativo ou histórico de estágio divergente.

### A1 — Repositórios fazem trabalho de Application Service e Domain Service

**Prioridade: P1.**

`CrmRepository`, `FinanceRepository`, `ProjectsRepository` e `ClientsRepository` não são apenas repositórios. Eles fazem validação de entrada, calculam valores, aplicam transições de estado, coordenam vários registros, escrevem histórico e auditam comandos.

Exemplos:

- `CrmRepository.moveOpportunityStage()` define a transição e grava o histórico.
- `CrmRepository.createOpportunity()` cria uma oportunidade e também altera o lead de origem.
- `ClientsRepository.convertWonOpportunityToClient()` implementa outra forma de promover uma oportunidade para `won`, criando parte dos mesmos efeitos que pertencem ao fluxo comercial.
- `FinanceRepository` contém regra de liquidação, estorno, saldo e mudança de status.

Isso viola SRP e torna as regras difíceis de testar sem banco. Também permite que dois repositórios implementem a mesma regra de maneira diferente.

**Correção proposta**

Separar três responsabilidades:

1. **Domínio:** invariantes, estado válido e comportamento de entidades/agregados.
2. **Aplicação:** casos de uso que coordenam agregados, autorização de aplicação, transações, auditoria e portas externas.
3. **Infraestrutura:** carregamento, persistência, mapeamento SQL e implementação de integrações.

O repositório deve carregar e persistir agregados e expor consultas. A decisão de negócio deve ficar em um caso de uso ou serviço de domínio, conforme a natureza da regra.

Não transformar consultas de listagem em carregamento de agregados completos. Read models/DTOs são apropriados para telas e relatórios.

### A2 — O Console não tem domínios ricos consistentes

**Prioridade: P1.**

Há pastas chamadas `crm`, `finance`, `projects`, `clients`, `settings` e `portal-ops`, mas várias são organizadas principalmente em torno de Page + Repository. Os principais tipos de CRM (`CompanyRecord`, `LeadRecord`, `OpportunityRecord`) são interfaces de dados declaradas no próprio repositório. `LifecycleStage`, `LeadStatus` e `stageSlug` são usados como strings/aliases, e a máquina de estados da oportunidade não está representada por um objeto de domínio.

Financeiro utiliza valores monetários como `string | number` e status como `string`. Existem `toCents()`/`fromCents()`, o que é um começo útil, mas ainda não existe um tipo `Money` que carregue valor e moeda nem entidades que expressem as invariantes de contas a receber, contas a pagar, liquidação e estorno.

Projetos também são majoritariamente records e operações SQL. O Portal não apresenta uma camada `domain` explícita; `PortalAuthService` reúne vários fluxos e acessa SQL diretamente.

Há bons exemplos a preservar:

- `apps/site/src/leads/domain/Lead.ts` e `CorporateEmail.ts` expressam validação do lead e um Value Object de e-mail.
- `apps/labs/src/media-downloader/domain/value-objects/MediaSourceUrl.ts` encapsula a identificação/normalização da origem da mídia.
- `apps/labs/src/whatsapp-sticker/domain/value-objects/StickerSpec.ts` encapsula regras de duração, corte e dimensões.
- `apps/console/src/observatory/domain/services/IncidentPolicy.ts` e outros serviços de domínio são uma base útil.

Há também um falso positivo de modelagem: `apps/console/src/meetings/domain/MeetingInvitation.ts` é uma classe estática que monta HTML de e-mail, escapa conteúdo, formata datas e gera uma URL do Meet. Isso é principalmente composição de mensagem/notificação, não uma entidade rica de reunião. O domínio deve modelar a reunião/agendamento e suas regras; o template HTML deve ficar num renderer/adapter de notificação.

**Correção proposta**

Modelar somente objetos que possuam invariantes e comportamento relevantes. Não criar uma entidade para cada tabela.

#### CRM / Sales

Candidatos a conceitos de domínio:

- `Lead` e suas transições de triagem/conversão.
- `Company` e `Contact`, com identidade e regras de associação explícitas.
- `Opportunity` como agregado responsável pelo próprio estágio, fechamento, motivo de perda e histórico de transição.
- `PipelineStage`/`OpportunityStage` como conceito validado, não string arbitrária.

Casos de uso iniciais: `IngestLead`, `TriageLead`, `CreateOpportunity`, `MoveOpportunityStage` e `ConvertWonOpportunityToClient`.

O fluxo de conversão deve ter uma única implementação de negócio. `ClientsRepository` não deve reimplementar a transição comercial.

#### Finance

Conceitos de domínio:

- `Money` (minor units + currency), com soma/subtração apenas entre moedas compatíveis.
- `Receivable` e `Payable`, com saldo, liquidação parcial/total e cancelamento.
- `FinancialTransaction` e `Reversal`, com regras contra estorno duplicado e estorno de estorno.

Casos de uso: `CreateReceivable`, `SettleReceivable`, `CreatePayable`, `SettlePayable` e `ReverseTransaction`.

#### Project Delivery

Conceitos de domínio: `Project`, `Task`, `Milestone`, `ProjectUpdate` e políticas de transição. Uma alteração de status deve passar por uma transição explícita que valide o estado anterior e produza histórico.

#### Client Portal

Modelar contexto de identidade/membership e contexto de entrega externa. O `companyId` autenticado precisa continuar vindo do contexto de sessão no servidor. Não compartilhar agregados de CRM diretamente com o Portal; expor projeções/contratos de leitura e comandos autorizados.

#### Observatory e Search Intelligence

Observatory já possui serviços de domínio, mas ainda precisa melhorar as fronteiras de dependência. Search Intelligence tem um `domain/ports` muito pequeno e concentra auditoria/orquestração em serviços e repositórios; deve ganhar modelos para `SeoProperty`, `CrawlRun`, `CrawlFrontierItem`, `PageSnapshot`, `IssueOccurrence` e `SeoTask`, especialmente para estados e transições.

### A3 — Handlers viraram dispatchers de vários domínios

**Prioridade: P1.**

`apps/console/src/internal-os/internalOsHandler.ts` atende ações de CRM, clientes, projetos, tarefas, reuniões, financeiro, configurações e Portal Bridge por meio de strings em `req.query.action`. `apps/portal/src/http/portalApiHandler.ts` faz algo semelhante com `resource`/`action` e executa consultas SQL diretamente para algumas operações de perfil. `seoApiHandler.ts` também reúne muitas operações.

Manter um endpoint físico consolidado pode ser uma decisão legítima por causa do limite de funções serverless. Isso **não** obriga a manter um handler de domínio monolítico.

**Correção proposta**

Manter os entry points físicos atuais, mas criar dispatchers finos:

```text
api/internal/os.ts
  -> InternalOsHttpRouter
      -> crm routes -> CRM use cases
      -> finance routes -> Finance use cases
      -> delivery routes -> Project use cases
      -> meetings routes -> Meeting use cases
      -> portal-ops routes -> Portal Management use cases
```

Cada controller deve validar schema HTTP, autenticar/autorizar na borda, chamar um caso de uso e mapear o resultado para HTTP. Não deve calcular saldos, fazer transições, compor SQL ou coordenar agregados.

Usar Zod (já presente no stack) para validar request DTOs na borda. Erros de domínio devem ser mapeados por um handler central para status HTTP sem expor mensagens internas.

### A4 — Há violações pontuais da direção de dependência

**Prioridade: P1.**

`apps/console/src/observatory/application/RunScheduledChecksUseCase.ts` importa `HmacRequestVerifier` diretamente de `infrastructure/security`. O caso de uso conhece um detalhe concreto de infraestrutura para assinar chamadas HTTP.

`ObservatoryContainer.ts` fica dentro de `application`, mas instancia adaptadores Neon, Upstash, Resend e sincronização externa. Ele é o composition root, não um caso de uso.

**Correção proposta**

- Definir uma porta de aplicação para assinatura/autenticação de requests de serviço (ou separar assinatura de request para um adapter de saída).
- Implementar essa porta em `infrastructure/security`.
- Mover a montagem do runtime para `bootstrap`/`composition`/entry point.
- Domínio e Application não devem importar Vercel, Neon, Upstash, Resend, React ou classes concretas de `infrastructure`.
- Application pode depender de interfaces/ports; Infrastructure implementa as ports.

### A5 — `shared` está funcionando como um depósito de coisas compartilhadas

**Prioridade: P1/P2.**

`packages/shared` reúne UI, tema, i18n, rotas, telemetria, segurança HTTP, health check e helpers de mídia. Esses módulos têm ciclos de vida e runtimes diferentes (browser, serverless Node e conteúdo específico de produto).

Um caso concreto é `packages/shared/src/i18n/SiteRoutes.ts`: o mesmo arquivo declara rotas institucionais e rotas de ferramentas do Labs (`TOOL_HUB_SEGMENTS`, `TOOL_SLUGS`), além de `BASE_URL = https://yesode.com`. Isso preserva uma propriedade do monólito anterior mesmo depois da separação Site/Labs.

As traduções `pt.json`, `en.json` e `es.json` também estão centralizadas em arquivos grandes e únicos para todos os produtos. É necessário verificar se cada app está carregando namespaces que não usa.

**Correção proposta**

- Manter em shared apenas contratos/utilitários realmente transversais e estáveis.
- Mover os route maps do Site para `apps/site` e os route maps do Labs para `apps/labs`.
- Separar i18n comum (idioma, fallback, carregamento) do conteúdo/namespace específico de cada app.
- Se houver necessidade real de pacotes compartilhados, dividi-los por coesão: por exemplo, `ui-kit`, `telemetry-client` e `http-security`. Não criar um pacote para cada arquivo.
- Nunca compartilhar um modelo de domínio só porque duas aplicações usam nomes parecidos. Compartilhar contratos de integração, não entidades internas de outros contextos.

### A6 — Componentes e páginas concentram navegação, estado, API e apresentação

**Prioridade: P2.**

Exemplos de concentração:

- `apps/console/src/seo/presentation/SeoRoutes.tsx` (aprox. 46 KB) contém tabs, tipos de resposta da API, estado de propriedades/crawls/issues/tasks, formulários e operações de carregamento.
- `apps/labs/src/catalog/LabsRoutes.tsx` (aprox. 30 KB) mistura roteamento, conteúdo de landing pages e apresentação.
- `MediaDownloaderWorkspace.tsx` e `WhatsAppStickerWorkspace.tsx` concentram bastante estado e interface.
- `CrmPage.tsx` chama `adminFetch`, monta payloads de comando e atualiza a tela diretamente.

**Correção proposta**

Separar por experiência/caso de uso, não por fragmentação arbitrária:

- Pages/Routes cuidam de composição e navegação.
- Hooks ou controllers de apresentação cuidam do estado da tela e chamadas a API.
- API clients tipados isolam endpoints e DTOs.
- Componentes visuais recebem dados e callbacks; não implementam regras de domínio.
- Formulários convertem dados de UI em comandos e exibem erros de validação.

Não mover regra de negócio para hooks. O hook deve chamar o caso de uso via API, não duplicar regra no browser.

### A7 — Adaptadores muito amplos e portas pouco focadas

**Prioridade: P2.**

`NeonHttpPostgresAdapter.ts` tem aproximadamente 64 KB e `InMemoryObservatoryStorageAdapter.ts` aproximadamente 34 KB. Isso indica que o contrato de storage do Observatory provavelmente concentra operações de múltiplos grupos de dados e que cada implementação precisa carregar uma superfície grande.

**Correção proposta**

Revisar `ObservatoryPorts.ts` e aplicar Interface Segregation por capacidades coesas (por exemplo, health checks, incidents, telemetry/visits, notifications, settings/retention), somente onde os consumidores realmente precisarem de subconjuntos distintos. Não criar uma interface por método. Dividir adapters por responsabilidade/consulta e preservar contratos estáveis.

O adaptador InMemory deve ser adequado ao conjunto de testes e preservar os mesmos invariantes observáveis da implementação Postgres. Não deve virar um segundo banco de dados escrito manualmente com semântica diferente.

### A8 — Armazenamento de entregáveis do Portal é apenas InMemory

**Prioridade: P0 se upload/download já estiver ativo em produção; caso contrário P1 antes de liberar o recurso.**

`apps/portal/src/http/portalApiHandler.ts` instancia `new InMemoryPortalStorageProvider()` no escopo do módulo. `PortalStorageProvider.ts` declara uma porta e uma implementação `InMemoryPortalStorageProvider`, mas não apresenta uma implementação persistente equivalente.

Memória de processo em funções serverless não é storage durável: instâncias diferentes podem não compartilhar o mesmo objeto e uma nova instância pode não ter os bytes enviados pela anterior. O banco pode guardar a referência enquanto o arquivo deixou de existir.

**Correção proposta**

- Implementar um adapter durável (Cloudflare R2, seguindo o padrão já usado pelo Search Intelligence, ou outro storage decidido no ADR do Portal).
- Resolver o provider no composition root por ambiente.
- Permitir o provider InMemory somente em testes/desenvolvimento.
- Falhar fechado em produção se o storage durável estiver ausente.
- Testar upload em uma instância e download em outra, tenant isolation, checksum, expiração e deleção.

### A9 — Bundles gerados e documentação não refletem claramente o código-fonte

**Prioridade: P2.**

O repositório mantém arquivos gerados em `apps/*/api/*.js`. Alguns bundles têm centenas de KB ou ultrapassam 1 MB. `scripts/bundle-api.ts` usa `bundle: true` e não configura `external` nem `minify`. A estratégia pode ser válida para os deploys Vercel atuais, mas deixa o repositório com muitos artefatos compilados e dependências repetidas.

**Correção proposta**

- Marcar explicitamente os `api/*.js` como artefatos gerados e nunca editá-los manualmente.
- Gerar bundles determinísticos no pipeline de build/deploy se a estratégia Vercel atual permitir; não remover arquivos do Git antes de provar a descoberta das funções em Preview.
- Medir tamanho por endpoint e analisar dependências duplicadas.
- Externalizar dependências nativas suportadas pelo runtime, de forma controlada, e validar cold start, limites de função e deploy antes de alterar a estratégia.
- Definir um check que compare a saída gerada com o source/manifest e falhe quando houver drift.

O `README.md` está claramente desatualizado: descreve diretórios `src/modules/*`, menciona um `pnpm run dev` de servidor Express que não existe no `package.json` raiz atual e descreve uma sequência de build diferente do script `build` atual. Documentos de inventário anteriores à separação devem ser mantidos como histórico, mas identificados como tal.

### A10 — Guardrails arquiteturais ainda são mais fracos do que as intenções

**Prioridade: P1/P2.**

Existe ESLint e há regras de `no-restricted-imports` para impedir algumas dependências entre apps. Porém, o CI atual não executa `pnpm run lint`, e as regras não expressam a direção `domain -> application -> infrastructure` dentro de cada contexto.

`phase2-boundaries.test.ts` e `phase4-boundaries.test.ts` ajudam a proteger separação entre apps, mas são verificações por padrões/texto e não substituem regras de dependência por camada.

**Correção proposta**

- Adicionar `pnpm run lint` ao workflow de CI.
- Criar regras de import por contexto: `domain` não importa camadas externas; `application` importa `domain` e ports; `infrastructure` implementa ports; `presentation` não importa adapters de banco.
- Impedir imports diretos entre bounded contexts, exceto por contratos explícitos ou APIs de aplicação.
- Adicionar testes unitários de domínio, testes de aplicação com ports fake e testes de integração para persistência/transações.

---

## 4. Arquitetura-alvo recomendada

Manter as quatro aplicações. Dentro delas, tornar os contextos de negócio visíveis na raiz. Um exemplo para o Console:

```text
apps/console/src/
├── bootstrap/
│   ├── createConsoleRuntime.ts
│   ├── routes/
│   └── api/
│       ├── internalOsRouter.ts
│       ├── observatoryRouter.ts
│       └── seoRouter.ts
├── identity-access/
│   ├── domain/
│   ├── application/
│   ├── infrastructure/
│   └── presentation/
├── customer-relationship/
│   ├── domain/
│   │   ├── entities/
│   │   ├── value-objects/
│   │   ├── policies/
│   │   └── events/
│   ├── application/
│   │   ├── use-cases/
│   │   └── ports/
│   ├── infrastructure/
│   │   ├── persistence/
│   │   └── integrations/
│   └── presentation/
├── finance/
│   ├── domain/
│   ├── application/
│   ├── infrastructure/
│   └── presentation/
├── project-delivery/
│   ├── domain/
│   ├── application/
│   ├── infrastructure/
│   └── presentation/
├── client-portal-management/
│   ├── domain/
│   ├── application/
│   ├── infrastructure/
│   └── presentation/
├── meetings/
├── observability/
├── search-intelligence/
└── platform/
    ├── persistence/
    ├── notifications/
    └── security/
```

O desenho acima é uma direção, não uma obrigação de criar todas as pastas vazias em todos os contextos. Cada contexto deve nascer com as camadas que realmente possui. Em particular, `domain` só aparece quando existem regras e invariantes de domínio para expressar.

### Fronteiras entre contextos

- **Customer Relationship** é dono de leads comerciais, empresas, contatos e oportunidades.
- **Client Portal Management** é dono de convites, memberships, permissões e publicação/acesso externo. Não deve editar diretamente o agregado de Opportunity.
- **Project Delivery** é dono de projetos, tarefas, milestones e atualizações.
- **Finance** é dono de recebíveis, pagáveis, transações e estornos.
- **Meetings** é dono de agendamento, participantes, decisões e follow-ups; templates de e-mail pertencem à infraestrutura de comunicação.
- **Observability** e **Search Intelligence** são contextos separados, mesmo que ambos monitorem sistemas.
- `platform` oferece capacidades técnicas transversais. Não deve conter `Company`, `Opportunity`, `Money` ou outras regras de negócio específicas.

### Regras de dependência

```text
Presentation -> Application -> Domain
Infrastructure -> Application ports / Domain contracts
Bootstrap -> Presentation + Application + Infrastructure
Domain -X-> Application / Infrastructure / Frameworks
```

O domínio não importa React, Vercel, Neon, Upstash, Resend, Playwright, `process.env` ou objetos HTTP.

A camada de aplicação coordena casos de uso e transações, mas não deve depender de implementações concretas de infraestrutura.

---

## 5. Plano de implementação incremental

### Fase 0 — Congelar arquitetura e estabelecer guardrails

**Objetivo:** parar a expansão do acoplamento antes de mover código.

Entregas:

1. Registrar este desenho num ADR de arquitetura do monorepo.
2. Mapear bounded contexts, ownership de dados e integrações permitidas.
3. Adicionar `pnpm run lint` ao CI.
4. Criar regras de import por camada e contexto, inicialmente nos módulos novos.
5. Criar um Architecture Decision Log para exceções temporárias, com owner e condição de remoção.
6. Corrigir o README raiz e marcar inventários antigos como documentos históricos.

**Aceite:** CI bloqueia imports `domain -> infrastructure`, `application -> adapter concreto` e dependências cruzadas não autorizadas. O README permite que uma pessoa nova execute os comandos reais do monorepo.

### Fase 1 — Unidade de trabalho e persistência transacional

**Objetivo:** garantir atomicidade sem reescrever todos os repositórios.

Entregas:

1. Separar `SqlExecutor` de `UnitOfWork`.
2. Implementar transações no adapter Neon usado pelo Console.
3. Criar testes de contrato para `UnitOfWork` com rollback e commit.
4. Fazer `AuditLogService` aceitar o executor transacional para que auditoria de comando seja atômica.
5. Definir estratégia explícita de concorrência: row lock ou optimistic concurrency por aggregate/version onde necessário.
6. Não fazer chamadas HTTP/e-mail dentro da transação; introduzir outbox somente para fluxos que realmente exigirem entrega confiável.

**Aceite:** uma falha em qualquer etapa de liquidação, estorno, mudança de estágio ou conversão não deixa estado parcial no banco. Duas requisições concorrentes não duplicam liquidação/estorno nem corrompem histórico.

### Fase 2 — Vertical slice de Finance

**Objetivo:** usar Finance como primeiro contexto com domínio rico porque seus invariantes têm impacto financeiro direto.

Entregas:

1. Criar `Money` com valor em centavos e moeda explícita.
2. Criar `Receivable`, `Payable` e `FinancialTransaction` com invariantes reais.
3. Encapsular `settle`, `partiallySettle`, `cancel` e `reverse` no domínio quando aplicável.
4. Criar ports de repositório e casos de uso `SettleReceivable`, `SettlePayable`, `ReverseTransaction`.
5. Mover SQL e mapeamento para adapters Postgres.
6. Preservar DTOs/read models das telas, sem forçar carregamento de agregados em consultas de listagem.
7. Migrar as rotas atuais para os casos de uso, mantendo a URL/contrato externo durante a transição.

**Aceite:** nenhum controller ou repository decide saldo/status; invariantes são testados sem banco; integração confirma atomicidade e concorrência.

### Fase 3 — Vertical slice de CRM / Sales

**Objetivo:** consolidar o ciclo Lead → Opportunity → Client sem duplicação de regras.

Entregas:

1. Modelar `Opportunity` e transições válidas de estágio.
2. Modelar `PipelineStage`/política de pipeline para evitar strings livres.
3. Criar `CreateOpportunity` e `MoveOpportunityStage`.
4. Criar `ConvertWonOpportunityToClient` como caso de uso de aplicação que coordena CRM, contrato e criação opcional de projeto via portas explícitas.
5. Remover a lógica de promover oportunidade para `won` de `ClientsRepository`.
6. Definir eventos/histórico e auditoria numa única transação.
7. Criar uma camada anti-corruption entre Site Lead Capture e CRM Lead; não compartilhar objetos de domínio entre apps.

**Aceite:** todas as mudanças de estágio passam por uma política única; histórico e audit log sempre correspondem ao estado persistido; uma conversão repetida é idempotente.

### Fase 4 — Project Delivery, Meetings e Portal Management

**Objetivo:** tirar regras de workflow dos repositories e handlers restantes.

Entregas:

1. Modelar transições de `Project` e `Task`.
2. Criar casos de uso para atualizações de projeto, bloqueio/desbloqueio de tarefa e conversão de pedido do Portal em tarefa interna.
3. Consolidar o fluxo de reunião/agendamento como domínio; mover HTML, escaping e renderização de convite para um adapter de e-mail.
4. Separar `PortalAuthService` em casos de uso menores (invite, activate, password login, magic link, refresh rotation, profile) e adapters de token/hash.
5. Fazer o Portal consumir contratos de aplicação/projeções e manter isolamento por empresa derivado da sessão.
6. Implementar storage durável para entregáveis e remover `InMemoryPortalStorageProvider` do runtime de produção.

**Aceite:** transições inválidas são recusadas no domínio; Portal não consulta ou altera dados de CRM/Finance sem porta/contrato; upload e download funcionam entre instâncias separadas.

### Fase 5 — Observatory e Search Intelligence

**Objetivo:** alinhar contextos que já possuem uma estrutura parcialmente limpa.

Entregas:

1. Mover `ObservatoryContainer` para `bootstrap/composition`.
2. Remover import de `HmacRequestVerifier` concreto de `RunScheduledChecksUseCase`; criar porta e adapter.
3. Revisar `ObservatoryPorts.ts` e dividir somente contratos excessivamente amplos.
4. Separar adapters Postgres e InMemory por capacidades, evitando um único adapter com dezenas de responsabilidades.
5. Em Search Intelligence, modelar lifecycle de `SeoProperty`, `CrawlRun`, `CrawlFrontierItem` e `SeoTask`.
6. Mover transições de tarefas e política de crawl para domínio/aplicação; deixar `SeoRepository` como persistência.
7. Preservar o crawler técnico já implementado: refatorar a orquestração, não reescrever fetcher/parser/SSR F.

**Aceite:** dependências respeitam a direção da Clean Architecture; estados de `CrawlRun`/`SeoTask` não podem ser alterados por strings arbitrárias em handlers; adapters testam o mesmo contrato.

### Fase 6 — Handlers, UI e contratos de apresentação

**Objetivo:** fazer a árvore do código expressar os contextos e reduzir componentes monolíticos sem comprometer as rotas atuais.

Entregas:

1. Manter uma função física por endpoint consolidado quando necessário, mas delegar a routers/controllers menores por contexto.
2. Introduzir DTOs e schemas por comando/consulta.
3. Quebrar `SeoRoutes.tsx` em Overview, Audit, Pages, Actions e Reports, com API client e hooks de apresentação por tela.
4. Separar Labs landing/catalog do roteamento e das páginas de ferramentas.
5. Separar os workspaces de Media Downloader e Sticker em componentes focados e estado de apresentação.
6. Garantir que componentes React não contenham regras de domínio nem SQL/infra.

**Aceite:** controllers só validam/autorizaram/mapearam HTTP; UI só apresenta e envia comandos; o comportamento de domínio continua testável fora do React.

### Fase 7 — Shared, bundles e higiene do monorepo

**Objetivo:** remover a herança do monólito e tornar os artefatos compreensíveis.

Entregas:

1. Separar `SiteRoutes` e rotas de Labs; remover o `BASE_URL` institucional do pacote usado por outros hosts.
2. Revisar os namespaces de tradução e carregamento por aplicação/feature.
3. Definir o que realmente é `shared` e extrair capacidades coesas, sem criar pacotes por vaidade.
4. Medir os bundles serverless por endpoint e reduzir dependências duplicadas com estratégia de `external`/minification validada em Preview.
5. Marcar bundles gerados e testar geração determinística; não editar o output manualmente.
6. Atualizar README, ADRs, runbooks e status dos planos antigos.

**Aceite:** cada aplicação possui suas próprias rotas; dependências compartilhadas têm dono/coerência; cada bundle tem tamanho monitorado e deploy comprovado.

---

## 6. Ordem de execução recomendada

Não paralelizar a remodelagem de vários domínios antes de existir a infraestrutura transacional e os guardrails. A ordem recomendada é:

1. **Fase 0:** CI + regras arquiteturais + mapa de contextos.
2. **Fase 1:** Unit of Work e consistência transacional.
3. **Fase 2:** Finance (piloto de domínio rico).
4. **Fase 3:** CRM/Sales (piloto de workflow e cross-context use case).
5. **Fase 4:** Project Delivery e Portal Management.
6. **Fase 5:** Observatory e Search Intelligence.
7. **Fase 6:** handlers e apresentação.
8. **Fase 7:** shared, bundles e documentação.

Cada fase deve ser entregue em PRs pequenos por contexto, mantendo os contratos HTTP e o esquema do banco até existir migração aprovada. Evitar um PR que renomeia todas as pastas e troca simultaneamente as regras de negócio.

---

## 7. Regras de engenharia que devem ser permanentes

1. **Domain não conhece infraestrutura.** Nada de SQL, HTTP, Vercel, React, e-mail, `process.env` ou adapters concretos no domínio.
2. **Application coordena; Domain decide invariantes.** Use cases implementam orquestração, autorização de aplicação, Unit of Work e chamadas às ports.
3. **Repository persiste e consulta.** Não deve decidir transições, liquidar recebíveis, converter clientes ou enviar e-mails.
4. **Aggregates são fronteiras de consistência, não espelhos de tabelas.** Só crie um agregado quando houver invariantes que precisem ser consistentes juntas.
5. **Value Objects eliminam estados inválidos.** `Money`, e-mail, identificadores e estados devem ter regras claras quando o domínio exigir.
6. **Não compartilhar entidades entre bounded contexts.** Compartilhar contratos de integração e eventos publicados, não os modelos internos.
7. **Leituras não precisam ser ricas por obrigação.** DTOs/read models são aceitáveis para tabelas, dashboards e relatórios.
8. **Auditoria não pode divergir do comando.** Escritas locais relacionadas são transacionais; efeitos externos seguem após commit/outbox.
9. **HTTP é adaptador.** `req`, `res`, status code e nomes de query param não atravessam Application/Domain.
10. **Abstrações precisam de consumidor real.** Sem frameworks internos genéricos para todos os repositórios, factories, buses ou event systems antes de existir uma necessidade concreta.
11. **Testar invariantes no nível mais barato.** Domain unit tests; Application tests com ports fake; Integration tests para Postgres/Neon; E2E para fluxos reais.
12. **A arquitetura é validada por CI.** Import rules, lint, typecheck, testes e builds precisam bloquear regressões.

---

## 8. O que NÃO fazer

- Não reescrever o monorepo inteiro para uma arquitetura ideal de uma só vez.
- Não transformar cada tabela em entidade ou cada endpoint em um agregado.
- Não criar um `BaseRepository<T>`, `GenericService<T>` ou `BaseUseCase<T>` que apague as diferenças do domínio.
- Não mover todas as regras para Domain Services: comportamento que pertence a `Opportunity` deve estar em `Opportunity`.
- Não introduzir microserviços, Kafka, Redis/BullMQ ou event sourcing só para parecer DDD.
- Não duplicar os mesmos modelos de Company/Client/Project entre Console e Portal; defina contratos/projeções entre contextos.
- Não fragmentar componentes apenas para reduzir contagem de linhas.
- Não excluir bundles Vercel do Git até provar que o pipeline de deploy continua descobrindo e empacotando todas as funções.

---

## 9. Definition of Done arquitetural

Um contexto só deve ser considerado migrado quando:

- [ ] A árvore de pastas revela o domínio e seus casos de uso.
- [ ] As invariantes relevantes estão expressas em entidades, Value Objects ou Domain Services.
- [ ] A camada Domain não importa Application, Infrastructure ou frameworks.
- [ ] A camada Application depende de ports, não de classes concretas de infraestrutura.
- [ ] Os adapters de persistência não implementam workflows de negócio.
- [ ] Operações com múltiplas escritas usam Unit of Work.
- [ ] Testes puros cobrem estados válidos/inválidos e transições.
- [ ] Testes de integração cobrem rollback, concorrência, idempotência e persistência.
- [ ] Controllers não contêm regras de negócio nem SQL.
- [ ] UI não contém regras de domínio.
- [ ] O CI aplica lint, typecheck, testes e build.
- [ ] Documentação e ADRs refletem o estado real do código.

---

## 10. Conclusão

A Yesode já tem uma boa fundação operacional: aplicações separadas, monorepo, contratos de integração, módulos de domínio em alguns pontos, adapters e testes. O que ainda falta é fazer a arquitetura interna refletir o negócio, principalmente no Console.

**A primeira mudança não deve ser criar 40 entidades. Deve ser garantir que uma operação como liquidar um recebível ou converter uma oportunidade seja uma única decisão de negócio, executada atomicamente e protegida por invariantes.**

Depois que Finance e CRM demonstrarem o padrão, o restante do repositório pode migrar sem uma reescrita e sem perder as entregas já feitas.
