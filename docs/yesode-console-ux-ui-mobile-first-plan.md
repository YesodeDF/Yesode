# Yesode Console — Plano de UX/UI Desktop + Mobile

**Data da revisão:** 08/12/2026  
**Escopo:** `apps/console` do monorepo `YesodeDF/Yesode`  
**Objetivo:** oferecer experiências realmente adequadas a desktop, tablet e celular, mantendo os mesmos dados, permissões e regras de negócio.

---

## 1. Decisão de produto

O Console não deve ser uma aplicação desktop comprimida para caber em uma tela de celular. Deve ser **uma única aplicação com duas experiências de uso deliberadamente diferentes**:

- **Desktop:** estação de trabalho operacional. Densidade de informação maior, visão simultânea de dados, navegação persistente, tabelas, filtros visíveis, atalhos de teclado e painéis lado a lado.
- **Mobile:** central de operação rápida. Prioridade para o que exige atenção, leitura em sequência, ações frequentes com uma mão, cartões resumidos, navegação inferior e detalhes em telas próprias ou bottom sheets.
- **Tablet:** experiência intermediária. Navegação compacta ou drawer, duas colunas apenas quando houver espaço real e controles touch-first.

A regra é: **mesmo domínio e mesma capacidade funcional; hierarquia, navegação e apresentação adaptadas ao contexto**. Não criar uma versão mobile simplificada que esconda ações importantes, nem duplicar regras de negócio para cada dispositivo.

## 2. Diagnóstico do código atual

A inspeção foi feita em modo leitura na branch `main`, com foco no shell e nas páginas do Console. Não foram executados builds, testes ou medições em dispositivos reais nesta revisão. Portanto, os itens abaixo são evidências estáticas do código, não resultados de teste visual em aparelhos.

| Evidência encontrada | Impacto provável na experiência |
|---|---|
| `apps/console/src/observatory/presentation/AdminLayout.tsx` mantém um `<aside>` de `250px` em um layout flexível, sem uma navegação mobile própria. | Em uma viewport estreita, a sidebar continua consumindo largura que deveria pertencer ao conteúdo. |
| O mesmo `AdminLayout.tsx` aplica `padding: '2rem'` no `<main>` e `overflowY: 'auto'`. | O conteúdo perde área útil no celular; o comportamento de rolagem e o espaço do shell precisam ser redesenhados. |
| `apps/console/src/console.css` define `font-family: 'Times New Roman', Times, serif` em `:root`. | A tipografia global não parece apropriada para um console operacional moderno e prejudica consistência e leitura de interface. |
| `console.css` contém apenas estilos globais mínimos; o layout depende bastante de estilos inline espalhados pelas páginas. | Breakpoints, consistência visual, estados de foco e correções mobile ficam difíceis de governar globalmente. |
| `ProjectsPage.tsx` e `FinancePage.tsx` usam grids com `minmax(300px, 1fr)`; `OverviewPage.tsx` usa `minmax(320px, 1fr)` em uma das composições. | Essas larguras mínimas podem forçar colunas comprimidas ou overflow em telas pequenas, especialmente com padding e gaps. |
| `CrmPage.tsx` usa abas e formulários com vários controles na mesma linha; `ProjectsPage.tsx` combina criação de tarefa e seleção de projeto/data em linha. | Formulários e navegação secundária podem ficar densos e difíceis de operar por toque. |
| `SeoRoutes.tsx` contém estado, carregamento, ações e várias áreas funcionais no mesmo componente; `MonitoringPage.tsx` também mantém navegação interna com seis abas. | Além da adaptação visual, a complexidade de cada tela dificulta criar composições mobile específicas sem regressões. |
| `FinancePage.tsx` executa `settleReceivable` diretamente no clique, sem uma etapa explícita de revisão/confirmação; envia `accountId: 1` no payload. | Uma ação financeira sensível fica fácil de disparar por engano; a escolha/identificação da conta também não está clara na interface. |
| `ClientsPage.tsx` apresenta ações de conversão diretamente na linha da oportunidade, e `PortalOpsPage.tsx` pede IDs numéricos de empresa/projeto em formulários. | A interface expõe detalhes internos e coloca ações de impacto em controles pouco guiados. |
| `AdminLayout.tsx` coloca ativação de 2FA, inclusive QR Code e formulário, na área lateral de conta. | O fluxo fica apertado em telas pequenas e a configuração por QR Code precisa de uma experiência mobile própria. |

### Conclusão do diagnóstico

A causa raiz é estrutural: o shell atual foi desenhado como layout desktop e as páginas foram compostas com estilos locais, sem uma linguagem responsiva consistente. Corrigir apenas com `@media` em alguns componentes vai reduzir sintomas, mas não resolver a experiência.

**Não recomendo começar substituindo componentes por uma biblioteca nova.** O projeto já usa React 19, Tailwind CSS 4, Lucide e tem PrimeReact instalado. Primeiro precisamos definir os padrões da interface e reutilizar o que já existe; qualquer troca de biblioteca deve responder a uma lacuna demonstrada.

---

## 3. Princípios de UX que devem governar o Console

1. **Ação antes de decoração.** Cada página precisa deixar evidente o que está acontecendo, o que exige atenção e qual é a próxima ação útil.
2. **Mobile não é desktop menor.** Alterar prioridade, hierarquia, navegação e interação; não apenas reduzir tamanhos.
3. **Uma tela, uma tarefa principal.** Evitar colocar criação, filtros, dados e configurações concorrendo pela atenção no celular.
4. **Detalhe sob demanda.** Começar com resumo legível; abrir detalhes por navegação dedicada, disclosure ou bottom sheet.
5. **Densidade contextual.** Desktop pode mostrar mais colunas e controles; mobile deve mostrar os campos que ajudam a decidir e deixar o restante no detalhe.
6. **Ações críticas exigem contexto.** Financeiro, conversão comercial, publicação externa, permissões e segurança nunca devem depender de um toque acidental.
7. **Sem diferenças de regra por dispositivo.** Permissões, validações, auditoria, estados e regras continuam no servidor/domínio. A UI apenas muda a apresentação.
8. **Não depender de hover.** Toda ação disponível no desktop precisa de alternativa visível e operável por toque e teclado.
9. **Estado preservado.** Ao abrir um detalhe e voltar, manter filtros, busca, aba, ordenação e posição da lista quando tecnicamente viável.
10. **Acessibilidade é requisito funcional.** Contraste, foco, labels, leitura por tecnologias assistivas e alvos de toque entram nos critérios de aceite.

---

## 4. Modelo de experiência por dispositivo

### 4.1 Desktop — estação de trabalho

**Viewports de referência:** 1280–1920 px de largura.

- Sidebar persistente com largura estável, grupos de navegação e estado ativo inequívoco.
- Em notebooks mais estreitos, permitir sidebar compacta (ícones + tooltip) para não esmagar a área útil.
- Header da página com título, contexto, filtros principais e ação primária alinhados.
- Tabelas/listas densas quando comparação entre registros for importante.
- Filtros e resumo visíveis ao mesmo tempo que os resultados.
- Detalhes em painel lateral quando a leitura do contexto original for útil.
- Suporte a teclado, foco claro, seleção de texto e ações em lote quando fizerem sentido.
- Painéis lado a lado para Overview, Financeiro, Projects e Observatory.

O desktop deve manter a produtividade de quem trabalha várias horas no Console. Não devemos reduzir a densidade de informação para fazer o desktop parecer um app mobile.

### 4.2 Mobile — central de operação rápida

**Viewports de referência:** 320–430 px de largura, principalmente portrait.

- Top bar compacta com marca/contexto, título curto e ações realmente globais.
- Navegação inferior fixa com cinco entradas principais, inicialmente: **Início, CRM, Projetos, Financeiro e Mais**. Validar a ordem com dados reais de uso antes de congelar.
- A área **Mais** reúne Clientes, Reuniões, Observatory, Search Intelligence, Portal do Cliente, Configurações, segurança e sair.
- Conteúdo em uma coluna, com respiro consistente e largura total disponível.
- Cards com hierarquia clara, sem transformar cada registro em um painel cheio de bordas e metadados.
- Ação principal fixa ou facilmente alcançável quando a tarefa exigir; evitar FABs decorativos ou ações concorrentes.
- Filtros avançados abrem em bottom sheet ou tela própria; filtros ativos aparecem como chips removíveis.
- Detalhes abrem como tela completa, não como drawer estreito.
- Formulários em coluna única; formulários longos podem usar etapas curtas com progresso e resumo antes de confirmar.
- Bottom sheets respeitam safe areas, têm altura máxima controlada, botão de fechar visível e rolagem interna.
- Navegação e ações precisam funcionar em uma mão, sem exigir precisão em alvos pequenos.

**O que não fazer no mobile:** reduzir a sidebar para 60 px sem resolver a navegação; colocar todas as abas em uma linha espremida; manter formulários horizontais; exigir rolagem horizontal para descobrir ações principais; apresentar tabelas minúsculas; esconder operações essenciais atrás de hover ou de menus ambíguos.

### 4.3 Tablet — transição real, não breakpoint improvisado

**Viewports de referência:** 640–1023 px.

- Drawer lateral acionado pelo header ou rail compacto conforme orientação e largura disponível.
- Uma coluna por padrão; duas colunas apenas quando cada uma mantiver largura legível.
- Navegação secundária como tabs horizontais roláveis ou menu contextual.
- Controles com dimensões touch-first mesmo quando a tela está em landscape.

### 4.4 Breakpoints iniciais

Usar breakpoints por espaço disponível, não por identificação do aparelho ou user-agent:

| Faixa | Comportamento esperado |
|---|---|
| `0–639px` | Mobile: top bar + bottom navigation, coluna única, detalhes em tela própria. |
| `640–1023px` | Tablet: drawer/rail compacto, layouts adaptáveis, grids de uma ou duas colunas conforme largura real. |
| `1024–1279px` | Desktop compacto: sidebar recolhível, conteúdo com limites de largura e grids com colunas moderadas. |
| `1280px+` | Desktop completo: sidebar persistente e maior densidade de informação. |

Esses valores são pontos de partida. A validação deve observar onde o conteúdo quebra, não obedecer cegamente aos números.

---

## 5. Arquitetura de navegação e shell

### Desktop

- Sidebar: Overview; CRM; Clientes; Projetos; Reuniões; Financeiro; Observatory; Search Intelligence; Portal do Cliente; Configurações.
- Área inferior da sidebar: usuário, estado do 2FA e sair. A configuração do 2FA sai do rodapé da sidebar e ganha uma tela/fluxo de segurança apropriado.
- Conteúdo com largura e padding responsivos, sem `padding: 2rem` fixo em toda a faixa de telas.

### Mobile

- Top bar com título/contexto da rota, botão de voltar quando estiver em detalhe e ação primária contextual.
- Bottom navigation persistente para as cinco entradas principais.
- “Mais” abre uma página de navegação ou sheet de altura confortável, com grupos claros; não um menu minúsculo.
- A rota atual deve continuar refletida na navegação, inclusive quando estiver dentro de uma seção secundária.
- Back button do navegador e gesto do sistema não podem perder o estado do formulário/lista sem aviso.

### Responsabilidade técnica

O shell controla apenas navegação, viewport e estrutura de apresentação. Não deve decidir permissões de negócio nem carregar diretamente dados de cada módulo.

Estrutura sugerida, respeitando a arquitetura do Console e sem mover todos os módulos em uma única PR:

```text
apps/console/src/
├── presentation/
│   ├── shell/
│   │   ├── AdminLayout.tsx
│   │   ├── DesktopSidebar.tsx
│   │   ├── MobileTopBar.tsx
│   │   ├── MobileBottomNavigation.tsx
│   │   └── MoreNavigation.tsx
│   ├── components/
│   │   ├── PageHeader.tsx
│   │   ├── ResponsiveList.tsx
│   │   ├── DataCard.tsx
│   │   ├── FilterSheet.tsx
│   │   ├── DetailSheet.tsx
│   │   ├── ConfirmActionDialog.tsx
│   │   ├── EmptyState.tsx
│   │   ├── LoadingState.tsx
│   │   └── InlineFeedback.tsx
│   └── styles/
│       ├── tokens.css
│       ├── primitives.css
│       └── responsive.css
├── overview/presentation/
├── crm/presentation/
├── clients/presentation/
├── projects/presentation/
├── finance/presentation/
├── meetings/presentation/
├── portal-ops/presentation/
├── observatory/presentation/
└── seo/presentation/
```

A estrutura é um destino gradual, não uma exigência de criar pastas vazias ou deslocar todos os arquivos de uma vez. Cada módulo continua dono de sua apresentação específica. Os componentes compartilhados são apenas padrões visuais e de interação, não um novo lugar para regras de CRM, Financeiro ou Projetos.

### Componentes compartilhados que valem a pena criar

- `PageHeader`: título, descrição curta, breadcrumbs/voltar e ação primária.
- `ResponsiveList`: mesma coleção de dados, renderizada como tabela/lista no desktop e cards no mobile. Não deve decidir regras de negócio.
- `FilterSheet`: filtros mobile com aplicar, limpar e estado dos filtros ativos.
- `ConfirmActionDialog`: confirmação contextual para operações irreversíveis ou sensíveis.
- `DetailSheet`/`DetailPage`: detalhe no desktop como painel lateral e no mobile como página completa; os dois recebem a mesma projeção de leitura.
- `EmptyState`, `LoadingState`, `ErrorState` e `InlineFeedback`: estados consistentes, inclusive para retry.

Não criar um componente universal que aceite dezenas de flags e tente resolver todas as páginas. Componentes devem ter responsabilidade visual clara e APIs pequenas.

---

## 6. Direção visual e design system

### 6.1 Linguagem visual

Manter o Console escuro como base durante a primeira entrega, mas eliminar a aparência de um conjunto de telas independentes. A interface deve parecer uma ferramenta de operação premium: tipografia sans-serif, hierarquia tipográfica firme, espaçamento previsível, contraste consistente e cor semântica usada com moderação.

A cor de destaque definitiva deve vir dos tokens oficiais da marca Yesode. Não espalhar novos hexadecimais por componentes nem escolher um verde/azul isolado sem consolidar a paleta primeiro.

### 6.2 Tokens obrigatórios

Centralizar tokens para:

- superfícies: canvas, sidebar/topbar, card, elevated surface;
- texto: primary, secondary, muted, disabled;
- bordas e divisores;
- accent e estados: success, warning, danger, info;
- espaçamento, radius, sombras e elevação;
- tipografia, line-height e escala;
- breakpoints e dimensões de navegação;
- focus ring e motion duration.

Corrigir a tipografia global de `Times New Roman` para uma stack sans-serif adequada à interface. A escolha final deve ser carregada de forma consistente e não depender de fontes externas bloqueantes.

### 6.3 Escala e componentes

- Texto comum com tamanho confortável; no mobile, inputs não devem ficar abaixo de 16 px para evitar zoom automático em navegadores móveis.
- Alvos touch de referência: pelo menos 44 × 44 CSS px para controles principais.
- Focus ring visível e consistente; não remover `outline` sem substituto acessível.
- Estados: default, hover, focus-visible, pressed, disabled, loading, success, warning e error.
- Status sempre indicado por texto/ícone além de cor.
- Motion curto e funcional; respeitar `prefers-reduced-motion`.
- Ícones Lucide com tamanho e stroke consistentes; ícone sem rótulo só quando o significado for universal e tiver nome acessível.

### 6.4 Formulários

- Labels visíveis; placeholder não substitui label.
- `inputMode`, `autoComplete`, tipos de input e teclado apropriado no mobile.
- Erros próximos ao campo e resumo no topo quando necessário.
- Botão de envio com estado loading e prevenção de submissão duplicada.
- Ações irreversíveis em área separada dos botões comuns.
- No mobile, formulário longo deve virar tela própria ou wizard curto; evitar modal pequeno com scroll dentro de scroll.

---

## 7. Plano de experiência por módulo

### 7.1 Overview — transformar em briefing operacional

**Desktop**
- KPIs em uma linha ou grid amplo.
- Pipeline, fluxo de caixa, projetos em risco, tarefas vencidas e saúde dos serviços com relações visíveis.
- Notificações e pendências em painéis paralelos.

**Mobile**
1. Seção “Precisa de atenção”: incidentes, tarefas vencidas, oportunidades paradas e recebíveis vencidos.
2. “Hoje”: próximas reuniões e tarefas com prazo próximo, quando esses dados estiverem disponíveis.
3. KPIs essenciais em cards compactos, com ênfase em valor e tendência/contexto.
4. Atalhos para criar tarefa, registrar reunião, abrir lead e verificar incidentes.
5. Notificações em uma lista curta com navegação direta para o item relacionado.

Não tentar reproduzir todo o dashboard desktop em uma coluna infinita. A home mobile responde primeiro: “o que precisa da minha atenção agora?”.

### 7.2 CRM — triagem e acompanhamento comercial

**Desktop**
- Tabela de leads com colunas comparáveis, filtros visíveis e seleção/ações em lote quando necessárias.
- Pipeline em visão adequada à comparação de estágios; detalhe do lead/oportunidade em painel lateral.
- Busca e filtros persistentes.

**Mobile**
- Leads em cards com nome, empresa, origem, data, status e próximo passo — nesta ordem de prioridade.
- Ações rápidas de qualificação claramente rotuladas; mudança de status abre seleção confortável e confirma o resultado.
- Oportunidades em lista agrupável por etapa, com valor, próxima ação, data e sinalização de parada.
- Toque no registro abre detalhe completo; botão “Voltar” preserva a lista e os filtros.
- Busca abre campo em largura total; filtros avançados ficam em sheet.
- Criar oportunidade/empresa em tela ou sheet com formulário de uma coluna.

Não colocar quatro tabs extensas com contagens e controles numa barra apertada. No mobile, usar navegação secundária legível e rolável, com indicação de aba ativa.

### 7.3 Projetos e tarefas — fila de execução

**Desktop**
- Resumo de projetos e tarefas lado a lado, visão de calendário/lista ou board se os dados sustentarem essa necessidade.
- Filtros por cliente, responsável, status e prazo.
- Mudanças rápidas de estado e acesso ao detalhe do projeto.

**Mobile**
- Priorizar fila de tarefas: vencidas, hoje, próximas e bloqueadas.
- Filtros curtos por “Minhas”, “Abertas”, “Vencidas” e “Concluídas”, se houver atribuição confiável.
- Card de tarefa com título, projeto/cliente, prazo e status; atualizar status por controle grande e explícito.
- Projetos como lista de cartões; ao tocar, abrir página com visão geral, tarefas e marcos.
- “Nova tarefa” abre um fluxo simples: título → projeto (selecionado por nome, não ID) → prazo → salvar.

### 7.4 Financeiro — clareza e proteção contra erro

**Desktop**
- Resumo do fluxo de caixa; abas/segmentos para Recebíveis, Pagáveis e Transações.
- Listas densas com busca, filtros, vencimento, saldo restante e status.
- Ações financeiras separadas das ações de navegação.

**Mobile**
- Um resumo conciso no topo; depois segmentos “A receber”, “A pagar” e “Movimentações”.
- Cada recebível/pagável como card: contraparte, descrição, vencimento, valor esperado, recebido/pago, saldo restante e status.
- Filtros por vencido, em aberto, pago e período em sheet.
- Ao registrar recebimento, abrir confirmação com valor restante, valor a receber agora, conta de destino, data e identificação do título. Para baixa parcial, permitir informar o valor apenas se a operação de aplicação aceitar essa modalidade.
- Exigir revisão explícita antes de confirmar e mostrar comprovante/resumo após a operação.
- Estorno/reversão exige fluxo próprio com motivo e explicação do impacto; não pode ser uma opção indistinguível de uma edição comum.

**Bloqueio de lançamento:** antes de implementar a tela final, resolver a dependência atual de `accountId: 1`. A interface não deve fingir que o usuário escolheu uma conta; a conta deve vir de seleção real ou de uma política de conta padrão explicitamente apresentada e validada no servidor.

### 7.5 Clientes e conversão

**Desktop**
- Lista/tabela de clientes e painel de dados relacionados.
- Conversões disponíveis a partir da oportunidade ganha, com resumo de contrato e projeto resultante.

**Mobile**
- Cards de cliente com status, quantidade de projetos e valor contratado.
- Conversão como fluxo guiado: oportunidade → revisão de dados → contrato/projeto → confirmação.
- Não exibir duas ações de conversão concorrentes sem explicar a diferença. O usuário deve compreender se será criado apenas o cliente/contrato ou também um projeto.
- Usar busca/autocomplete por empresa; evitar exigir que o usuário saiba IDs.

### 7.6 Reuniões e follow-ups

**Desktop**
- Agenda/lista de reuniões com criação rápida e detalhes visíveis.
- Follow-ups associados à reunião e convertidos em tarefas.

**Mobile**
- Próximas reuniões primeiro, com data/hora, participantes e status.
- Criação em tela própria/sheet com campos verticais e seleção de data/hora confortável.
- Follow-up criado dentro do detalhe da reunião, com CTA destacado.
- Formulário de convite separado do registro interno, para evitar misturar tarefas diferentes na mesma tela.

### 7.7 Portal do Cliente — operação interna

**Desktop**
- Painéis para solicitações, membros/convites, projetos publicados e atualizações.
- Visão de detalhe em duas colunas quando fizer sentido.

**Mobile**
- Inbox de solicitações como experiência inicial; status, empresa, categoria e prioridade legíveis.
- Converter solicitação em tarefa com escolha de projeto/responsável por nome.
- Convite em wizard curto: empresa → e-mail/nome → papel → revisar → gerar convite.
- Compartilhamento/publicação com preview do que ficará visível ao cliente e confirmação final.
- Dados sensíveis de convite devem ter opção explícita de copiar e instrução de validade; evitar despejar código e link em uma linha sem hierarquia.

### 7.8 Observatory — operação em situações de atenção

**Desktop**
- Visão operacional completa: saúde dos serviços, analytics, bugs, incidentes e configurações.
- Filtros amplos e dados comparáveis; tabelas e gráficos quando úteis.

**Mobile**
- Primeiro mostrar estado geral e incidentes ativos, não seis tabs simultâneas.
- Cada serviço como card com estado, última verificação e latência; tocar abre detalhe.
- Incidentes e bugs priorizados por severidade/estado e com ação de reconhecimento fácil de alcançar.
- Analytics prioriza tendência/resumo e permite abrir intervalo/filtro em sheet; dados tabulares completos ficam no detalhe.
- Configurações e administração de usuários ficam em seção secundária, nunca misturadas à operação diária.

### 7.9 Search Intelligence — modo avançado no desktop, triagem no mobile

**Desktop**
- Manter profundidade técnica: propriedades, runs, auditoria, páginas, recomendações, tarefas e relatórios.
- Usar tabelas para comparação e painel de detalhe para diagnóstico.
- Separar claramente monitoramento do crawl, resultados do audit e execução de ações.

**Mobile**
- Home da seção com propriedades e status da última auditoria.
- Run em andamento com progresso, páginas processadas, falhas e estado do worker em resumo.
- Issues em cards por prioridade/severidade, com código, página afetada e explicação curta.
- Ao abrir uma issue, mostrar evidência e recomendação em seções recolhíveis.
- Action Center e atualização de status precisam continuar utilizáveis.
- Relatórios e campos técnicos muito extensos podem ser desktop-first, mas não podem gerar overflow nem esconder a informação essencial no mobile.
- O fluxo “inspecionar URL” deve usar formulário próprio, não depender de `window.prompt` no celular.

### 7.10 Segurança, perfil e 2FA

- Retirar a ativação de 2FA da área fixa da sidebar e criar fluxo de segurança dedicado.
- Em mobile, explicar se o QR Code deve ser escaneado por outro dispositivo; oferecer alternativa manual segura para configurar no mesmo aparelho.
- Mostrar a chave secreta apenas durante a etapa necessária, com affordance explícita para copiar e orientação para não compartilhá-la.
- Alterar senha, sessões e logout com estados, confirmações e acessibilidade adequados.

---

## 8. Padrões de interação e comportamento

### Listas, tabelas e detalhes

- Desktop pode usar tabela quando comparação entre colunas acelera o trabalho.
- Mobile deve converter a mesma informação em cards/lista hierárquica, mostrando apenas colunas decisórias; os detalhes continuam acessíveis.
- Não usar `overflow-x: auto` como estratégia padrão para resolver tabela no celular. Reservar rolagem horizontal para grids realmente tabulares e com affordance explícita.
- Não usar hover para revelar botões essenciais.
- Menu de ações deve ter rótulos textuais e alvo grande; não esconder o único caminho para uma operação.

### Modais, drawers e bottom sheets

- Desktop: modal central ou painel lateral conforme a tarefa.
- Mobile: sheet para filtro/ação curta; página completa para formulário longo ou detalhe com muito conteúdo.
- Todo overlay deve controlar foco, permitir fechar por botão e Escape, impedir interação indevida com o fundo e devolver foco ao acionador.
- Evitar scroll aninhado quando a tarefa puder ser apresentada em tela própria.

### Feedback e estados

Toda mutação deve ter:

- estado de envio/loading;
- prevenção de duplo clique;
- feedback de sucesso ou erro com mensagem acionável;
- atualização da lista/indicadores sem perda de contexto;
- confirmação antes de ações sensíveis;
- tratamento de sessão expirada e falha de rede.

### Navegação e preservação de contexto

- Busca, filtros, aba e página devem sobreviver à abertura e fechamento do detalhe.
- Navegação mobile deve suportar botão Voltar do navegador e o botão Voltar da interface.
- Em formulários com alterações não salvas, perguntar antes de descartar.
- Não fazer persistência local de dados sensíveis sem necessidade; preservar apenas o estado de navegação e os filtros não sensíveis.

---

## 9. Acessibilidade, segurança e qualidade

Critérios obrigatórios:

- Conformidade direcionada a WCAG 2.2 AA nos fluxos críticos.
- Contraste mínimo de 4.5:1 para texto normal e 3:1 para texto grande/componentes relevantes.
- Navegação integral por teclado no desktop, com ordem de foco coerente e `:focus-visible`.
- Labels programáticos em inputs; mensagens de erro associadas ao campo; estados comunicados a leitores de tela.
- Alvos touch principais de 44 × 44 CSS px como padrão de produto.
- Nenhuma funcionalidade crítica disponível apenas por hover.
- Suporte a `prefers-reduced-motion`.
- Testar zoom e tamanhos de texto sem perda de conteúdo/ação.
- Safe areas no iOS (`env(safe-area-inset-*)`) para top/bottom navigation.
- Botões de confirmação não devem depender apenas de cor; texto deve dizer exatamente o que será executado.
- Permissões e validações de segurança continuam sendo verificadas no backend, mesmo que a navegação esconda opções indisponíveis.

### Segurança de ações sensíveis

- Financeiro: confirmação com dados do título, valor, conta e data; idempotência e proteção contra envio repetido no backend.
- Conversão comercial: mostrar efeitos da conversão (cliente/contrato/projeto) antes de executar.
- Portal: preview do conteúdo e público-alvo antes de publicar.
- Usuários e permissões: confirmar papel, empresa e acesso concedido.
- 2FA: proteger segredo e deixar claro quando ele será mostrado/copied.

---

## 10. Plano de implementação por fases

A implementação deve ser incremental, em PRs pequenos. O shell e os padrões compartilhados vêm antes da adaptação de todas as páginas, mas cada módulo deve ser entregue como vertical slice testável. Não fazer uma migração visual de dezenas de arquivos em um único PR.

### Fase 0 — Baseline e inventário de tarefas

**Objetivo:** estabelecer o que significa “experiência ruim” com evidência observável.

Entregas:
- Inventariar rotas, componentes, formulários, tabelas, ações críticas e overlays do Console.
- Registrar screenshots e dimensões para as telas-chave em viewport mobile, tablet e desktop.
- Definir de 5 a 8 tarefas críticas para teste: localizar um lead, qualificar lead, mover oportunidade, criar tarefa, registrar/consultar recebível, abrir incidente, registrar reunião e convidar membro externo.
- Levantar eventos de uso existentes. Caso não haja dados suficientes, instrumentar eventos agregados de navegação/ação, sem coletar conteúdo sensível, e respeitar políticas de privacidade.
- Medir overflow horizontal e tempo/taxa de conclusão das tarefas selecionadas.

**Aceite:** baseline documentado e conjunto de fluxos priorizados por frequência, impacto e risco. Não começar redesenhando telas por preferência pessoal.

### Fase 1 — Fundação visual e responsiva

**Objetivo:** criar a infraestrutura de apresentação sem tocar nas regras de negócio.

Entregas:
- Corrigir stack tipográfica global e criar tokens de cor, superfície, espaçamento, radius, tipo e foco.
- Definir breakpoints e container widths.
- Criar primitives de botão, input, select, badge/status, card, page header, skeleton, empty/error state e feedback.
- Criar padrões para formulário, filtro e confirmação.
- Remover estilos inline repetidos nos componentes que forem migrados; não tentar reescrever todo o CSS de uma vez.
- Garantir que o layout não force largura mínima maior que a viewport.

**Aceite:** tokens centralizados, componentes com estados definidos, nenhuma regressão visual desktop nas páginas migradas e sem overflow nas larguras de referência.

### Fase 2 — Shell adaptativo e navegação mobile

**Objetivo:** eliminar o principal obstáculo estrutural do celular.

Entregas:
- Extrair shell desktop/mobile do `AdminLayout`.
- Desktop: sidebar persistente e versão compacta para notebooks.
- Tablet: drawer/rail conforme largura e orientação.
- Mobile: top bar, bottom navigation e seção “Mais”.
- Ajustar área principal, scroll, safe areas e overlays.
- Reposicionar perfil, segurança/2FA e logout para destinos próprios.

**Aceite:** em 320–430 px a navegação não ocupa largura lateral permanente; todas as rotas continuam acessíveis; nenhuma opção depende de hover; rota ativa e botão Voltar funcionam.

### Fase 3 — Mobile Core: Overview, CRM e Projetos

**Objetivo:** entregar valor operacional diário primeiro.

Entregas:
- Overview mobile como briefing de atenção/hoje/indicadores/atalhos.
- CRM com cards de leads, detalhe, busca e triagem touch-first.
- Oportunidades com estágio, valor e próxima ação legíveis.
- Projetos e tarefas com fila por prazo/status, detalhe e criação vertical.
- Desktop mantém tabelas/painéis adequados à produtividade.

**Aceite:** concluir os fluxos de visualizar e qualificar lead, mover oportunidade e atualizar/criar tarefa sem zoom, sem rolagem horizontal e sem perda de filtros/contexto.

### Fase 4 — Clientes, Reuniões e Portal do Cliente

**Objetivo:** organizar conversões e operação externa em fluxos guiados.

Entregas:
- Lista/detalhe mobile de clientes.
- Conversão guiada com preview de contrato/projeto.
- Agenda mobile e criação de reunião em formulário vertical.
- Follow-up associado à reunião.
- Inbox de solicitações do Portal, criação de tarefa e wizard de convite/publicação.
- Substituir entrada manual de IDs por seletores com nomes pesquisáveis.

**Aceite:** nenhuma ação de conversão/publicação é executada sem resumo do impacto; convites, follow-ups e solicitações são operáveis por toque.

### Fase 5 — Financeiro e Observatory

**Objetivo:** priorizar segurança, legibilidade e reação rápida.

Entregas:
- Financeiro mobile com segmentos Receber/Pagar/Movimentações e cartões.
- Fluxo de baixa/recebimento com revisão e conta explícita; tratar valor parcial de forma coerente com a API/use case.
- Fluxo de reversão independente, com motivo e impacto.
- Observatory mobile centrado em saúde e incidentes; configurações em área secundária.
- Gráficos adaptados com resumo, tendências e alternativa textual.

**Aceite:** registrar recebimento exige revisão e não depende de conta invisível/hardcoded; incidentes críticos são encontrados e reconhecidos sem navegar por seis abas espremidas.

### Fase 6 — Search Intelligence e Configurações

**Objetivo:** tornar a ferramenta técnica utilizável em campo sem sacrificar a experiência desktop avançada.

Entregas:
- Mobile para propriedades, status do crawl, issues prioritárias, detalhes e Action Center.
- Filtros avançados em sheet.
- Substituir `window.prompt` no fluxo de inspeção de URL por formulário acessível.
- Detalhes técnicos em seções recolhíveis e relatórios com download claro.
- Segurança/2FA e gestão de usuários em páginas próprias.

**Aceite:** iniciar/verificar uma auditoria, abrir uma issue, compreender a recomendação e atualizar tarefa no mobile; nenhuma tabela ou bloco técnico estoura a viewport.

### Fase 7 — Hardening e regressão cross-device

**Objetivo:** garantir paridade de capacidade e qualidade nos três contextos.

Entregas:
- Testes automatizados dos fluxos críticos em viewport mobile, tablet e desktop.
- Testes de acessibilidade automatizados + revisão manual por teclado e leitor de tela.
- Matriz de dispositivos/navegadores.
- Revisão de performance e regressão de visual.
- Documentar padrões e checklist para novas páginas.

**Aceite:** todos os fluxos críticos passam; nenhum bug P0/P1 de navegação, overflow, perda de contexto ou execução acidental de ação financeira; CI executa a suíte responsiva relevante.

---

## 11. Estratégia de testes e matriz de viewports

### Viewports mínimos

| Contexto | Viewport |
|---|---|
| Mobile compacto | 320 × 740 |
| Mobile comum | 360 × 800 |
| Mobile amplo | 390 × 844 |
| Mobile grande | 430 × 932 |
| Tablet portrait | 768 × 1024 |
| Tablet landscape | 1024 × 768 |
| Notebook | 1366 × 768 |
| Desktop | 1440 × 900 |
| Desktop amplo | 1920 × 1080 |

### Navegadores e dispositivos

- iOS Safari em aparelho real ou BrowserStack equivalente.
- Android Chrome em aparelho real ou BrowserStack equivalente.
- Chrome, Firefox e Edge no desktop.
- Teste de teclado completo em desktop.
- VoiceOver/TalkBack nos fluxos críticos.

### Checklist por rota

- Sem overflow horizontal não intencional.
- Conteúdo não fica oculto sob top bar/bottom navigation.
- Ações principais são alcançáveis e têm rótulos claros.
- Formulários não provocam zoom inesperado e não perdem campos atrás do teclado.
- Sheet/dialog controla foco e respeita safe area.
- Estado vazio, loading, erro e sucesso foram desenhados.
- Voltar preserva filtros, busca e posição.
- Status tem texto/ícone, não só cor.
- Ações críticas têm revisão e feedback explícitos.
- O desktop continua funcional por mouse e teclado.

---

## 12. Métricas de sucesso

Coletar uma baseline antes de definir metas finais. Metas iniciais propostas:

| Métrica | Meta inicial |
|---|---|
| Fluxos críticos concluídos no mobile | 100% dos fluxos selecionados na Fase 0 disponíveis sem workaround desktop. |
| Overflow horizontal | Zero overflow não intencional em 320–430 px nas rotas aceitas. |
| Alvos touch | 100% das ações primárias com pelo menos 44 × 44 CSS px. |
| Ações críticas sem confirmação/contexto | Zero para baixa financeira, reversão, conversão, publicação e alteração de acesso. |
| Preservação de contexto | Busca/filtros/aba preservados ao abrir e fechar detalhes nos fluxos migrados. |
| Acessibilidade | Sem violações críticas nos fluxos principais; revisão manual WCAG 2.2 AA. |
| Tempo de tarefa | Reduzir o tempo mediano mobile em relação ao baseline; acompanhar separadamente por tarefa. |
| Erros de interação | Queda de submissões duplicadas, alterações acidentais e abandono de formulário. |

Não usar apenas Lighthouse ou uma pontuação de auditoria como prova de boa UX. A métrica decisiva é a pessoa conseguir concluir suas tarefas com precisão, contexto e pouco atrito.

---

## 13. Organização do trabalho e Definition of Done

### Estratégia de PRs

1. `console-ux-foundation`: tokens, tipografia, primitives e breakpoints.
2. `console-adaptive-shell`: sidebar compacta, top bar, bottom nav e More.
3. `console-mobile-overview-crm`: primeira entrega vertical de alto uso.
4. `console-mobile-projects`: fila e detalhe de tarefas.
5. `console-mobile-clients-meetings-portal`: fluxos guiados.
6. `console-mobile-finance`: revisão e confirmação de operações financeiras.
7. `console-mobile-observatory-seo`: triagem operacional e técnica.
8. `console-responsive-hardening`: acessibilidade, testes e documentação.

Cada PR deve ser pequeno o suficiente para revisar comportamento e screenshots antes/depois. Não misturar alteração de domínio, API e visual na mesma PR, salvo quando a UX revelar uma lacuna real de contrato — nesse caso, abrir uma tarefa de aplicação/API e resolver a dependência explicitamente.

### Definition of Done por tela

- Tem composição desktop e mobile deliberadas; tablet não quebra a transição.
- A mesma fonte de dados e os mesmos casos de uso alimentam as duas apresentações.
- Não há regra de negócio em CSS, componente ou hook de apresentação.
- Não há dependência de hover para ação essencial.
- Tem estados de loading, erro, vazio, sucesso e disabled.
- Busca/filtros/volta preservam contexto.
- Acessibilidade e dimensões touch foram verificadas.
- Screenshots comparativos foram anexados ao PR.
- Testes visuais e funcionais relevantes passam.
- Não introduz overflow horizontal ou regressão desktop.

---

## 14. Decisões que não devem ser tomadas agora

- **Não criar um app mobile separado.** Ainda não existe evidência de que isso seja necessário; duplicaria autenticação, navegação, manutenção e testes.
- **Não transformar o Console em PWA como primeiro passo.** Instalação, push e offline são decisões posteriores, condicionadas a um caso de uso real. Responsividade e UX mobile não dependem disso.
- **Não reescrever o Console inteiro em uma biblioteca nova.** Primeiro consolidar os componentes e verificar as lacunas do stack atual.
- **Não tornar todas as páginas “card-based” no desktop.** Tabelas e densidade são importantes para trabalho comparativo.
- **Não esconder recursos no celular por conveniência.** Mudar a apresentação, não retirar a capacidade. Recursos técnicos complexos podem ter uma experiência resumida, mantendo acesso ao detalhe.
- **Não antecipar uma arquitetura de frontend paralela à arquitetura de domínios.** A UI é uma camada de apresentação; não deve criar um segundo conjunto de regras ou modelos de negócio.

---

## 15. Ordem recomendada

A sequência com menor risco e maior retorno é:

**Baseline → Design system → Shell adaptativo → Overview/CRM/Projetos → Clientes/Reuniões/Portal → Financeiro/Observatory → Search Intelligence/Configurações → Hardening.**

A prioridade inicial deve ser tornar o celular realmente utilizável para as operações diárias — acompanhar o que precisa de atenção, tratar leads, mover oportunidades e atualizar tarefas. Em seguida, resolver os fluxos sensíveis de Financeiro, conversão e publicação. Por último, adaptar as áreas técnicas mais densas sem empobrecer sua versão desktop.

O resultado esperado não é simplesmente um Console “que cabe no celular”. É um produto em que o desktop favorece análise e throughput, enquanto o mobile favorece atenção, decisão e execução rápida — sem sacrificar segurança, clareza ou capacidade funcional.
