# Plano completo de SEO — Yesode

**Versão:** 1.0  
**Data:** 29 de novembro de 2026  
**Escopo:** `yesode.com` — aquisição B2B (Enterprise e SMBs), Yesode Labs (ferramentas gratuitas), presença internacional e visibilidade em mecanismos de busca e respostas de IA.  
**Status:** plano estratégico e técnico para implementação. Não representa alterações já publicadas no site.

---

## 0. Como usar este plano

Este documento consolida duas bases:

1. O diagnóstico e as recomendações da análise compartilhada pelo responsável da Yesode, incluindo observações sobre URLs indexadas, páginas `/en/`, `/pt/`, `/home/`, Yesode Labs, conteúdo e resultados de busca.
2. A estratégia complementar de arquitetura, SEO on-page, conteúdo, performance, dados estruturados, conversão e SEO para mecanismos de IA.

As observações sobre resultados do Google devem ser tratadas como **evidência de uma amostra de SERPs no momento da análise**, não como substitutas de Google Search Console (GSC), logs, crawl completo ou inspeção de status HTTP. Resultados de busca mudam e podem apresentar snippets inconsistentes.

### Legenda de confiança

- **Observado na análise compartilhada:** foi relatado diretamente no material enviado.
- **Recomendação:** decisão sugerida para melhorar o projeto.
- **Validar antes de implementar:** depende de código, GSC, analytics, logs, cadastro empresarial ou confirmação interna.
- **Não comprovado:** não deve ser anunciado como fato até existir evidência verificável.

### Objetivo de negócio

O SEO deve gerar oportunidades comerciais qualificadas para a Yesode, sem transformar tráfego de ferramentas gratuitas em uma métrica de vaidade. A estratégia trabalha com duas frentes distintas:

- **B2B Core:** empresas que precisam modernizar software, integrar sistemas, construir produtos digitais, automatizar operações e resolver desafios de arquitetura/engenharia.
- **Yesode Labs:** pessoas que procuram ferramentas gratuitas e utilitários online. Essa frente deve adquirir tráfego de intenção utilitária e fortalecer reconhecimento de marca sem tomar o lugar da proposta B2B na navegação principal.

A métrica principal não é apenas sessão orgânica. É **lead qualificado e receita originada ou influenciada por busca orgânica**, segmentados por idioma, página de entrada, serviço e tipo de visitante.

---

# 1. Diagnóstico consolidado

## 1.1 Problemas prioritários apontados na análise

| ID | Observação compartilhada | Impacto potencial | Ação | Confiança |
|---|---|---|---|---|
| D-01 | `/` e `/home/` aparecem indexados; `/home/` teria title em português e snippet em inglês | Duplicidade, sinais divididos e experiência inconsistente | Escolher URL canônica e aplicar redirect permanente quando o mapeamento confirmar equivalência | Observado na análise; revalidar no GSC e HTTP |
| D-02 | A amostra de resultados mostra mais URLs `/en/` do que páginas comerciais `/pt/`; no material, a página PT claramente visível era a política de privacidade | Menor presença orgânica brasileira para serviços B2B | Auditar rotas PT, renderização, indexabilidade, links internos, sitemap e cobertura no GSC | Observado na amostra; dimensão real depende do GSC |
| D-03 | B2B e ferramentas B2C coexistem no mesmo domínio | Mensagens, navegação e intenção de busca podem ficar confusas | Separar arquitetura, navegação, templates e mensuração; manter links contextuais úteis | Recomendação estratégica |
| D-04 | Existem páginas `/en/business`, `/en/case-studies` e `/en/tools` | Base internacional já construída | Preservar URLs que tenham histórico e mapear equivalentes PT antes de qualquer mudança | Observado na análise; validar todas as rotas |
| D-05 | Foram relatadas páginas de ferramentas para QR Pix, stickers e downloader | Possibilidade de tráfego orgânico de alto volume | Avaliar cada ferramenta por demanda, utilidade, direitos, segurança e capacidade de manter o produto | Oportunidade, não volume comprovado |

## 1.2 Diagnóstico crítico: `/home/` versus `/`

A análise compartilhada relata que Google indexou `https://yesode.com/` e `https://yesode.com/home/`, e que o resultado de `/home/` mistura title em português com snippet em inglês.

### Decisão recomendada

- Definir uma única URL para a homepage principal.
- Se `/home/` for apenas uma duplicata funcional da home, aplicar **301 server-side de `/home/` para a URL canônica escolhida**.
- Atualizar links internos, canonical, sitemap, hreflang e referências Open Graph para apontar à URL final.
- Se `/home/` for uma página realmente diferente, não redirecionar automaticamente: comparar conteúdo e intenção e decidir se deve ser mantida, consolidada ou receber canonical apropriada.
- Não redirecionar todas as URLs indiscriminadamente para a home. Redirecionar cada URL antiga para o substituto mais próximo; conteúdo sem substituto equivalente pode retornar 404/410 conforme a decisão editorial.

**Proposta inicial de arquitetura:** manter as rotas internacionais existentes (`/en/` e `/pt/`) enquanto o inventário confirma o que já está em produção. A homepage raiz `/` deve ter um papel inequívoco: página global em inglês ou seletor de idioma útil. Não manter `/`, `/home/` e `/en/` como cópias concorrentes da mesma homepage.

### Critério de aceite

- `/home/` responde com redirect permanente para a URL aprovada, caso seja duplicata.
- A URL final responde `200`.
- A URL final possui canonical autorreferente.
- Não existem links internos relevantes apontando para `/home/`.
- Sitemap não contém `/home/` se ela redireciona.
- Search Console passa a mostrar a URL final como canonical selecionada, após novo rastreamento.

A documentação do Google trata redirects permanentes como sinal forte de canonicalização; redirects server-side são preferíveis quando disponíveis. Referência: [Redirects and Google Search](https://developers.google.com/search/docs/crawling-indexing/301-redirects) e [Consolidate duplicate URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).

## 1.3 Desbalanceamento de indexação entre idiomas

O material compartilhado relata maior presença de páginas em inglês do que em português nos resultados consultados. Isso não prova, isoladamente, um bloqueio técnico: pode refletir idade das páginas, autoridade, demanda, conteúdo, links internos, indexação recente ou consultas usadas na análise.

### Auditoria obrigatória no GSC

Para cada diretório e idioma, levantar:

- URLs conhecidas, rastreadas, indexadas e excluídas.
- Motivos de exclusão: `noindex`, bloqueio por robots, duplicata, canonical escolhida pelo Google, soft 404, rastreada mas não indexada, descoberta mas não indexada.
- Impressões, cliques, CTR e posição por consulta e página.
- Última data de rastreamento.
- Inspeção de URL para homepage, páginas B2B, cases e ferramentas.

Criar uma planilha com: `URL`, `idioma`, `tipo`, `status HTTP`, `indexável`, `canonical declarada`, `canonical Google`, `noindex`, `hreflang`, `sitemap`, `links internos`, `cliques`, `impressões` e `ação`.

### SSR/SSG e conteúdo renderizado

- Conferir o HTML retornado no primeiro response e o HTML renderizado pelo navegador.
- Garantir que title, description, canonical, hreflang, H1, conteúdo principal, links internos e JSON-LD estejam disponíveis de maneira confiável aos crawlers.
- Preferir SSR/SSG/prerender para páginas comerciais e conteúdo editorial se a implementação atual depender fortemente de estado client-side.
- Não iniciar uma migração de framework apenas por ser SPA: primeiro comprovar o problema com inspeção de URL, HTML, renderização e rastreamento. Google consegue renderizar JavaScript, mas conteúdo essencial precisa ser acessível e a arquitetura precisa ser robusta.

## 1.4 B2B e Yesode Labs: separar intenção, não desperdiçar autoridade

A análise identifica conflito entre uma pessoa procurando consultoria de arquitetura enterprise e outra procurando um downloader ou criador de stickers. A separação faz sentido, mas não é correto presumir que qualquer ferramenta B2C “contamina” automaticamente a autoridade do domínio ou que links internos devam ser bloqueados.

### Recomendação

Manter inicialmente Yesode Labs no mesmo domínio, em silos de URL e experiência:

- B2B: páginas institucionais, serviços, cases, insights e conversão.
- Labs: diretório de ferramentas e páginas utilitárias, com interface, conteúdo e CTA próprios.

Separar a navegação principal e a mensuração. Incluir links contextuais entre Labs e a empresa somente onde fizerem sentido, por exemplo “Conheça a Yesode” ou “Desenvolvido pela Yesode”. Não inserir promoção B2B invasiva em cada interação da ferramenta.

Não migrar para `tools.yesode.com` apenas por receio abstrato de diluição. Subdomínio pode ser considerado depois, se houver razões reais de produto, tecnologia, operação, marca, risco ou métricas que justifiquem a mudança. A migração traz custo de redirects, reindexação, analytics, tracking, cookies e manutenção de autoridade.

---

# 2. Estratégia e posicionamento de busca

## 2.1 Prioridade por segmento

A estratégia acordada para a marca é posicionamento enterprise, mercado SMB e enterprise, e prioridade comercial para ambos. Isso precisa aparecer em mensagens e páginas diferentes.

| Segmento | Problema que busca resolver | Mensagem principal | Conversão |
|---|---|---|---|
| Enterprise | Sistemas críticos, legado, integração, escala, confiabilidade, governança e engenharia | Engenharia sênior para sistemas e operações críticas | Diagnóstico técnico / conversa com engenharia |
| SMB / Business | Processos manuais, retrabalho, integração de ferramentas, portais e automação | Sistemas sob medida e IA aplicada a processos reais | Diagnóstico operacional / conversa comercial |
| Labs / utilitários | Resolver uma tarefa rápida e específica | Ferramenta simples, gratuita e transparente | Uso da ferramenta; retorno; reconhecimento de marca |

## 2.2 Pilares de posicionamento

Priorizar uma narrativa verificável:

1. Engenharia de software e arquitetura para problemas de negócio reais.
2. Modernização incremental e integração de sistemas existentes.
3. Automação e IA aplicadas a fluxos operacionais, com supervisão e limites claros.
4. Entrega com senioridade, transparência técnica, propriedade intelectual e transferência de conhecimento quando isso estiver contratualmente garantido.
5. Resultados medidos por métricas e metodologia explícitas.

Evitar posicionar a Yesode como “faz tudo de tecnologia”. Cada página deve deixar claro: problema, perfil de cliente, abordagem, entregáveis, prova, riscos, limites e próximo passo.

## 2.3 Mapa de intenção

| Intenção | Exemplos de consultas | Página-alvo |
|---|---|---|
| Consultoria | consultoria de engenharia de software; enterprise software engineering consultancy | Home / página de consultoria |
| Software sob medida | desenvolvimento de software sob medida; custom enterprise software | Serviço de software sob medida |
| Modernização | modernização de sistemas legados; legacy modernization | Serviço de modernização |
| Integração | integração ERP CRM; SAP integration; TOTVS API integration | Serviço de integração |
| IA operacional | automação de processos com IA; business process automation AI | Serviço de automação e IA |
| Arquitetura | arquitetura de software enterprise; software architecture consultancy | Serviço de arquitetura |
| DevOps e confiabilidade | consultoria DevOps; observabilidade; DORA metrics | Serviço de DevOps/observabilidade |
| Evidência | cases de engenharia; software engineering case studies | Cases |
| Pesquisa técnica | Strangler Fig, CDC, CQRS, DORA, OpenTelemetry | Insights/blog |
| Ferramentas | gerador QR Code Pix; criar figurinha WhatsApp | Página de ferramenta |

**Importante:** as expressões acima são alvos propostos a partir da oferta e do material compartilhado. Não são volumes de busca confirmados. A seleção final deve ser validada com GSC, pesquisa de palavras-chave, SERP brasileira e intenção real dos clientes.

---

# 3. Arquitetura de informação e URLs

## 3.1 Estrutura recomendada

Não renomear URLs existentes sem inventário. Abaixo está a arquitetura de destino para novas páginas e expansão gradual.

```text
https://yesode.com/
├── /pt/
│   ├── /pt/servicos/
│   │   ├── /pt/servicos/engenharia-de-software/
│   │   ├── /pt/servicos/software-sob-medida/
│   │   ├── /pt/servicos/modernizacao-de-sistemas/
│   │   ├── /pt/servicos/integracao-erp-crm/
│   │   ├── /pt/servicos/automacao-processos-ia/
│   │   ├── /pt/servicos/arquitetura-de-software/
│   │   └── /pt/servicos/devops-observabilidade/
│   ├── /pt/empresas/                 (manter se já tiver histórico e função)
│   ├── /pt/cases/                    (ou rota atual equivalente)
│   ├── /pt/sobre/
│   ├── /pt/insights/
│   └── /pt/ferramentas/
│       ├── /pt/ferramentas/gerador-qr-code-pix/
│       ├── /pt/ferramentas/criar-figurinha-whatsapp/
│       └── /pt/ferramentas/baixar-videos-redes-sociais/
├── /en/
│   ├── /en/business                 (rota citada na análise; avaliar manutenção)
│   ├── /en/enterprise/              (se houver página distinta e necessária)
│   ├── /en/services/...
│   ├── /en/case-studies             (rota citada na análise)
│   ├── /en/insights/
│   └── /en/tools                    (rota citada na análise)
└── /es/                             (apenas páginas com tradução e suporte reais)
```

A URL acima é uma proposta de organização, não uma ordem para criar todas as páginas. Priorizar páginas com capacidade real de atender à intenção de busca. Páginas sem conteúdo único, oferta clara ou prova não devem ser publicadas apenas para aumentar o número de URLs.

## 3.2 Regras de arquitetura

- Uma intenção primária por página.
- Uma URL canônica por conteúdo e idioma.
- Slugs curtos, descritivos, estáveis e sem parâmetros desnecessários.
- Navegação B2B prioriza serviços, cases, metodologia, sobre e contato.
- Labs fica em uma área própria, mas rastreável e acessível por links internos.
- Blog/Insights organiza artigos em clusters ligados a serviços e cases.
- Não criar páginas regionais “Campinas”, “São Paulo”, “Brasil” ou outros locais sem operação, equipe, casos e conteúdo local real.
- Evitar páginas quase idênticas para cada stack ou setor, feitas apenas para capturar variações de palavra-chave.

## 3.3 Migração de URLs

Antes de alterar rotas:

1. Exportar todas as URLs do sitemap atual.
2. Exportar URLs e páginas com cliques/impressões no GSC.
3. Coletar links externos conhecidos (backlinks) e links internos.
4. Mapear URL antiga → URL final → motivo → tipo de redirect.
5. Testar cadeia, loop, status e destination.
6. Atualizar canonical, hreflang, sitemap, links internos, Open Graph e dados estruturados.
7. Monitorar 404, soft 404, perda de cliques e mudança de canonical durante as semanas seguintes.

---

# 4. Internacionalização: PT-BR, EN e ES

## 4.1 Regras para `hreflang`

Para cada página que possui equivalentes reais em outros idiomas:

- Declarar a si própria como alternativa.
- Declarar todas as versões equivalentes.
- Manter reciprocidade: a página PT aponta para EN e vice-versa.
- Usar código de idioma/região correto: `pt-BR` para português brasileiro; `en` para inglês genérico; `es` para espanhol genérico, ou região específica apenas quando o conteúdo realmente for direcionado àquela região.
- Usar URLs absolutas e canônicas.
- Não declarar uma versão alternativa se ela não existir ou não equivaler à página atual.
- Cada idioma tem canonical para sua própria URL, não para a versão de outro idioma.

### Exemplo de homepage em português

O exemplo abaixo assume que `/` é a homepage global em inglês e `/pt/` é sua equivalente brasileira. Ajustar se a decisão final de homepage for outra.

```html
<link rel="canonical" href="https://yesode.com/pt/" />
<link rel="alternate" hreflang="pt-BR" href="https://yesode.com/pt/" />
<link rel="alternate" hreflang="en" href="https://yesode.com/" />
<link rel="alternate" hreflang="x-default" href="https://yesode.com/" />
```

### Exemplo de página de serviço com equivalência

```html
<link rel="canonical" href="https://yesode.com/pt/servicos/modernizacao-de-sistemas/" />
<link rel="alternate" hreflang="pt-BR" href="https://yesode.com/pt/servicos/modernizacao-de-sistemas/" />
<link rel="alternate" hreflang="en" href="https://yesode.com/en/services/legacy-modernization/" />
```

Não declarar `x-default` apontando automaticamente para uma página em inglês em todas as situações. `x-default` é mais apropriado para uma página de seleção/fallback de idioma ou para uma página que a empresa escolheu explicitamente como destino padrão internacional. Pode ser omitido quando não houver esse fallback.

## 4.2 Seletor de idioma e redirecionamento geográfico

- Não forçar redirecionamento por IP/GeoIP que impeça usuários e crawlers de acessar as demais versões.
- Mostrar seletor de idioma consistente e links rastreáveis.
- Pode-se sugerir idioma com base no navegador, mas preservar a escolha do visitante.
- A homepage raiz deve ter um papel claro e acessível. Não deixar conteúdo diferente para bot e usuário.

## 4.3 Tradução de qualidade

- Não usar tradução automática sem revisão para claims, serviços, contratos, estudos de caso e termos técnicos.
- Adaptar exemplos, moeda, contexto comercial e terminologia.
- Não traduzir literalmente termos que não sejam naturais no mercado-alvo.
- Não traduzir todas as ferramentas para idiomas sem suporte de produto e atendimento.

Referência: [Localized versions of your pages — Google Search Central](https://developers.google.com/search/docs/specialty/international/localized-versions).

---

# 5. SEO técnico

## 5.1 Inventário de rastreabilidade

Para cada rota importante, validar:

- HTTP 200 para páginas indexáveis.
- Ausência de bloqueio indevido em `robots.txt`.
- Ausência de `noindex` inesperado.
- Canonical correta.
- Conteúdo principal acessível no HTML/renderização.
- Links internos com `href` real.
- Title, description e H1 próprios.
- Sitemap contém apenas canonical URLs indexáveis.
- Imagens relevantes têm `alt` descritivo e dimensões adequadas.
- Sem cadeia de redirects, loop, links quebrados ou soft 404.

## 5.2 `robots.txt`

Exemplo inicial conservador. Rever rotas internas e endpoints do projeto antes de bloquear qualquer caminho.

```txt
User-agent: *
Allow: /

User-agent: OAI-SearchBot
Allow: /

# Opcional: impedir rastreamento de treinamento da OpenAI.
# Só manter se essa for a decisão explícita da empresa.
# User-agent: GPTBot
# Disallow: /

Sitemap: https://yesode.com/sitemap_index.xml
```

Observações:

- OAI-SearchBot é usado para descoberta em buscas do ChatGPT; GPTBot tem finalidade distinta, relacionada ao rastreamento de conteúdo que pode ser usado no treinamento de modelos. As regras são independentes.
- Se a decisão da Yesode for permitir que o site apareça em buscas do ChatGPT, não bloquear `OAI-SearchBot` e também garantir que os IPs publicados para o crawler não sejam bloqueados por firewall/CDN.
- A decisão sobre GPTBot deve ser explícita e separada. Não assumir que permitir OAI-SearchBot implica permitir GPTBot.
- Não bloquear `/_next/` ou diretórios de assets indiscriminadamente. Isso pode impedir o carregamento de recursos necessários à renderização. Bloquear apenas endpoints privados, administrativos ou rotas sem valor de rastreamento, depois de testar.
- `robots.txt` controla rastreamento, não garante remoção de uma URL do índice. Para excluir páginas, usar a solução adequada (ex.: `noindex` acessível ao crawler ou remoção/404/410 quando apropriado).

Referência oficial: [Overview of OpenAI Crawlers](https://developers.openai.com/api/docs/bots).

## 5.3 Sitemap XML

Recomendação de índice de sitemaps para mensuração independente:

```text
/sitemap_index.xml
  ├── /sitemap-b2b-pt.xml
  ├── /sitemap-b2b-en.xml
  ├── /sitemap-cases.xml
  ├── /sitemap-insights.xml
  └── /sitemap-tools.xml
```

As divisões são úteis para organização e análise. Não são requisito para um site pequeno; um sitemap único também é válido. A estrutura final deve refletir as rotas reais.

Regras:

- Incluir apenas URLs canônicas, indexáveis e que respondam 200.
- Não incluir redirects, 404, 410, URLs `noindex`, filtros sem valor e duplicatas.
- Usar URLs absolutas.
- Atualizar `lastmod` apenas quando o conteúdo realmente mudar de forma significativa.
- Incluir alternates de idioma no sitemap se essa implementação for escolhida; manter consistência com o hreflang no HTML.
- Submeter o índice no GSC e Bing Webmaster Tools.

Referências: [Build and submit a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) e [Consolidate duplicate URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).

## 5.4 Canonical

- Canonical autorreferente em cada página indexável.
- Não canonicalizar página PT para EN ou vice-versa quando são versões localizadas reais.
- Não canonicalizar todas as páginas de serviço para a home.
- Páginas com parâmetros de tracking devem indicar a URL limpa como canonical quando o conteúdo for o mesmo.
- Não usar canonical para substituir redirect quando a URL antiga deve deixar de existir.
- Não colocar no sitemap uma URL que canonicaliza para outra.

## 5.5 Renderização e performance

A implementação deve validar a stack efetivamente usada no site. Se estiver em Vercel/Next.js, aproveitar recursos nativos de metadata, SSR/SSG e redirects. Se for outra stack, aplicar os equivalentes.

Checklist técnico:

- Conteúdo crítico renderizado no servidor ou pré-renderizado quando fizer sentido.
- Sem depender de interação, clique ou estado local para expor H1 e texto principal.
- Imagem hero dimensionada, comprimida e com formato moderno.
- `preload` apenas para recursos críticos realmente necessários.
- Fontes locais ou otimizadas, com `font-display` adequado.
- JavaScript de terceiros minimizado.
- Animações e vídeos não devem bloquear conteúdo ou interação.
- Lazy loading em imagens abaixo da dobra; não aplicar lazy loading à imagem LCP quando ela for o elemento principal.
- Definir `width`/`height` ou `aspect-ratio` para evitar layout shift.
- Cache e CDN configurados para assets estáticos.
- Monitorar dados de campo e laboratório separadamente.

Metas de boa experiência (percentil 75 dos acessos, por tipo de dispositivo):

| Métrica | Meta | O que mede |
|---|---:|---|
| LCP | ≤ 2,5 s | Carregamento do maior elemento visível |
| INP | < 200 ms | Responsividade às interações |
| CLS | < 0,1 | Estabilidade visual |

Essas são metas, não medições atuais do site. Usar GSC/CrUX para dados de campo e Lighthouse/PageSpeed Insights para diagnóstico. Referência: [Core Web Vitals](https://developers.google.com/search/docs/appearance/core-web-vitals).

## 5.6 Status HTTP e redirects

- `200`: página válida.
- `301`/`308`: mudança permanente.
- `302`/`307`: mudança temporária.
- `404`: recurso não encontrado.
- `410`: conteúdo removido deliberadamente, quando aplicável.

Testar a cadeia de cada URL antiga até a final. Não usar redirect JavaScript se um redirect server-side puder ser configurado.

---

# 6. SEO on-page: páginas comerciais

## 6.1 Página inicial

### Objetivo
Posicionar a Yesode como empresa de engenharia de software e automação para organizações, com linguagem que funcione para Enterprise e SMBs sem tentar explicar todas as ofertas no mesmo bloco.

### Title sugerido

**PT-BR:** `Yesode — Engenharia de Software, Arquitetura e IA`  
**EN:** `Yesode — Software Engineering & Applied AI`

### Meta description sugerida

**PT-BR:** `Engenharia de software, modernização de sistemas e automação com IA para empresas. Transforme operações complexas em sistemas confiáveis.`  
**EN:** `Software engineering, legacy modernization and applied AI for businesses. Turn complex operations into reliable digital systems.`

### H1 sugerido

**PT-BR:** `Engenharia de software para operações que não podem parar.`  
**EN:** `Software engineering for operations that cannot stop.`

### Seções recomendadas

1. Hero: problema resolvido, público e resultado esperado.
2. Dois caminhos claros: Enterprise e Business/SMBs.
3. Serviços principais com links para páginas dedicadas.
4. Metodologia: Discovery → Architecture → Build → Run, se essa for de fato a forma de trabalho entregue.
5. Cases com contexto, métricas, período e metodologia.
6. Diferenciais: senioridade, arquitetura, segurança, integração, propriedade intelectual e transferência de conhecimento — apenas quando confirmados.
7. CTA: diagnóstico ou conversa inicial.
8. Prova institucional: equipe, experiência, tecnologias, certificações e dados empresariais verificáveis.

## 6.2 Enterprise

### Intenção
Arquitetura de software enterprise, sistemas críticos, modernização, integração de ERPs e confiabilidade operacional.

**Title PT:** `Yesode Enterprise — Arquitetura e Sistemas Críticos`  
**Title EN:** `Enterprise Software Architecture & Critical Systems | Yesode`

**Description PT:** `Modernização de legados, arquitetura distribuída e integração ERP para operações críticas. Converse diretamente com engenharia sênior.`  
**Description EN:** `Modernize legacy platforms, integrate enterprise systems and improve reliability with senior software engineering.`

### Conteúdo necessário

- Perfil de empresa e complexidade ideal.
- Tipos de sistemas e integrações atendidos.
- Modernização incremental versus reescrita total.
- Arquitetura, segurança, observabilidade e governança.
- Processo de discovery e entregáveis.
- Como é formada a equipe e como ocorre a colaboração.
- Case relevante, com autorização e evidências.
- CTA para diagnóstico técnico.

### Claims que exigem comprovação

O material compartilhado sugere claims como squads seniores acoplados, observabilidade DORA, integração SAP/TOTVS/Oracle e transferência de IP de 100%. Publicar apenas se:

- A oferta realmente cobre esses itens.
- Existem profissionais, processos e casos que sustentam a capacidade.
- A definição contratual de IP está clara.
- O uso do termo “100%” está juridicamente e comercialmente correto.
- Métricas “live” ou “auditadas” têm fonte, período e método de cálculo.

## 6.3 Business & SMBs

### Intenção
Automação de processos, portais sob medida, integração ERP/CRM/WhatsApp e IA aplicada a processos.

**Title PT:** `Automação Empresarial e IA Aplicada | Yesode`  
**Title EN:** `Business Process Automation & Applied AI | Yesode`

**Description PT:** `Reduza retrabalho integrando sistemas e automatizando processos. Portais sob medida, APIs e IA aplicada à operação do seu negócio.`  
**Description EN:** `Reduce manual bottlenecks with custom portals, ERP/CRM integrations and practical AI automation built around your operations.`

### Conteúdo necessário

- Exemplos de tarefas manuais que podem ser automatizadas.
- Integrações reais e limites de cada plataforma.
- Quando usar automação tradicional, workflow ou agente de IA.
- Tratamento de exceções, supervisão humana e segurança.
- Modelo de diagnóstico, escopo e implantação.
- Métricas que podem ser acompanhadas: tempo de ciclo, erros, retrabalho, custo operacional e taxa de conclusão.
- CTA para diagnóstico de processo.

Evitar prometer redução específica de custos sem linha de base, período e método.

## 6.4 Páginas de serviço prioritárias

Criar apenas quando houver oferta, processo e evidências suficientes.

| Página proposta | Palavra-chave principal | Complementares | CTA |
|---|---|---|---|
| Software sob medida | desenvolvimento de software sob medida | custom software development, software B2B | Conversar sobre projeto |
| Modernização de sistemas | modernização de sistemas legados | legacy modernization, migração incremental | Avaliar legado |
| Integração ERP/CRM | integração ERP e CRM | APIs SAP/TOTVS/Oracle, integração de sistemas | Mapear integrações |
| Automação com IA | automação de processos com IA | AI workflow automation, agentes de IA empresarial | Diagnosticar processo |
| Arquitetura de software | arquitetura de software enterprise | microsserviços, arquitetura distribuída | Revisão arquitetural |
| DevOps e observabilidade | consultoria DevOps / observabilidade | DORA metrics, OpenTelemetry, SRE | Avaliar confiabilidade |

### Template obrigatório para cada serviço

1. Title, description, H1 e URL específicos.
2. Problema de negócio e sinais de que a empresa precisa do serviço.
3. Para quem é e para quem não é.
4. Abordagem e etapas de trabalho.
5. Entregáveis claros.
6. Tecnologias e padrões realmente dominados.
7. Riscos, trade-offs e decisões técnicas típicas.
8. Case ou exemplo ilustrativo identificado corretamente como real ou hipotético.
9. Perguntas frequentes úteis ao comprador (conteúdo visível; não para perseguir FAQ rich results).
10. CTA contextual.
11. Links para serviços relacionados, cases e conteúdo técnico.

## 6.5 Cases / estudos de caso

O material compartilhado sugere métricas de resultados como:

- `-62%` em lead time.
- Latência p95 `6,6x` menor.
- `-93%` em cancelamentos por ruptura de estoque.

Esses números devem ser tratados como **claims pendentes de validação**, não como fatos aprovados por este plano.

### Estrutura de cada case

- Cliente ou setor, respeitando confidencialidade.
- Contexto e problema inicial.
- Escopo e restrições.
- Estado anterior e baseline.
- Decisões arquiteturais e alternativas consideradas.
- Trabalho efetivamente realizado pela Yesode.
- Resultado medido, período, amostra e ferramenta de medição.
- Limitações e fatores externos.
- Tecnologias utilizadas.
- Depoimento ou aprovação do cliente, quando permitido.
- CTA para problema semelhante.

### Regras para métricas

- Definir numerador, denominador e fórmula.
- Informar janela de medição.
- Não comparar períodos não equivalentes.
- Diferenciar correlação de causalidade.
- Não usar “auditado” se não houve auditoria independente ou processo documentado.
- Se a identidade do cliente for confidencial, usar descrição de setor e contexto suficientemente genérica, sem revelar informação contratualmente protegida.

**Title PT:** `Cases de Engenharia de Software e Arquitetura | Yesode`  
**Description PT:** `Conheça projetos de engenharia, integração e modernização com contexto, decisões técnicas e resultados medidos em produção.`

---

# 7. Yesode Labs: estratégia de ferramentas gratuitas

## 7.1 Objetivo e estrutura

As ferramentas devem resolver uma tarefa real, rapidamente, com conteúdo de suporte que ajude o usuário a entender uso, segurança, privacidade e limitações.

Manter diretório próprio:

```text
/pt/ferramentas/
/en/tools/
```

Preservar páginas já indexadas que tenham tráfego, links ou histórico. Criar redirecionamentos apenas depois do mapeamento.

## 7.2 Ferramentas prioritárias indicadas pela análise

| Ferramenta | URL PT proposta | Intenção | Observação |
|---|---|---|---|
| Gerador de QR Code Pix | `/pt/ferramentas/gerador-qr-code-pix/` | criar QR Code Pix estático / QR com valor | Explicar payload, valor fixo, validação e cuidados antes do pagamento |
| Criador de figurinhas | `/pt/ferramentas/criar-figurinha-whatsapp/` | criar figurinha WhatsApp online grátis | Explicar formatos, limites, privacidade e processamento de mídia |
| Downloader de mídias | `/pt/ferramentas/baixar-videos-redes-sociais/` | baixar mídia de redes sociais | Revisão jurídica, direitos autorais, termos das plataformas e segurança são pré-requisitos |

As consultas exatas devem ser validadas com dados de busca. Não assumir “volume massivo” antes de ver cliques, impressões e demanda.

## 7.3 Conteúdo de cada ferramenta

Não existe obrigação de escrever exatamente 300–500 palavras. O conteúdo deve ser suficiente para explicar a ferramenta e responder às dúvidas reais sem atrapalhar o uso.

Estrutura:

1. H1 com tarefa e benefício.
2. A ferramenta utilizável imediatamente, sem esconder a função atrás de texto excessivo.
3. Instruções de uso em passos numerados.
4. Formatos aceitos, limites de tamanho/duração e requisitos.
5. Explicação do processamento: local no navegador ou enviado a servidor.
6. Política de retenção e exclusão de arquivos, se houver upload.
7. Privacidade e segurança, sem alegações absolutas sem testes.
8. Exemplos de uso.
9. Solução de problemas comuns.
10. FAQ visível com respostas verdadeiras.
11. Links para ferramentas relacionadas.
12. Link discreto e contextual para a Yesode.

## 7.4 Regras específicas por ferramenta

### QR Code Pix

- Informar se gera QR estático ou dinâmico.
- Explicar se aceita valor fixo, identificador/descrição e dados do recebedor.
- Validar o payload com biblioteca confiável e testes de leitura em diferentes apps bancários.
- Nunca afirmar que o QR confirma pagamento: ele apenas codifica os dados para pagamento.
- Incentivar conferência do nome do recebedor e valor no aplicativo bancário antes da confirmação.
- Não coletar dados financeiros sem necessidade.

### Figurinhas WhatsApp

- Explicar tamanho, proporção e formato final aceitos pelo fluxo real do produto.
- Testar conversão de imagem e vídeo em navegadores e dispositivos diferentes.
- Informar limites de upload e o que ocorre com os arquivos.
- Não prometer suporte animado se o formato ou aplicativo de destino não suportar o fluxo informado.
- Não manter cópias de mídia além do necessário sem informar isso claramente.

### Downloader de mídia

- Não construir a estratégia sobre a promessa “baixar YouTube sem anúncios” ou em alegações de contornar controles da plataforma.
- Avaliar direitos autorais, licenças, termos de uso das plataformas e regras aplicáveis antes de promover a ferramenta.
- Orientar o usuário a baixar apenas conteúdo próprio, autorizado ou disponibilizado com permissão.
- Não oferecer formas de burlar paywalls, DRM, autenticação, restrições de acesso ou mecanismos de proteção.
- Evitar campanhas e backlinks que posicionem a empresa como facilitadora de uso não autorizado.
- Revisar riscos legais e políticas de hospedagem/ads antes da promoção orgânica.

## 7.5 Métricas de Labs

- Impressões/cliques por ferramenta.
- Uso da ferramenta por sessão orgânica.
- Taxa de conclusão do fluxo.
- Erros e abandono.
- Retorno de usuários.
- Cliques contextuais para a marca B2B.
- Custo de infraestrutura por uso.

Não avaliar a ferramenta apenas por pageviews. Se gerar tráfego alto, mas com custo elevado, abuso ou nenhum valor de marca, revisar monetização, limites, UX ou sua permanência.

---

# 8. SEO off-page, marca e autoridade

## 8.1 Conteúdo técnico com distribuição

Priorizar materiais originais que demonstrem a experiência de engenharia da Yesode. O material compartilhado sugere quatro temas que podem formar os primeiros clusters:

1. **Modernização de legados:** “Strangler Fig na prática: como desacoplar um monólito sem interromper a operação”.
2. **Performance e escala:** “Como investigar e reduzir latência p95 com CQRS, Redis e OpenTelemetry”.
3. **Integração e dados:** “CDC versus cronjobs: como manter estoque consistente em operações omnichannel”.
4. **IA e automação B2B:** “Software sob medida versus SaaS por assento: quando a arquitetura própria se justifica”.

### Regras de publicação

- Artigo original no domínio como fonte principal.
- Incluir autoria real, experiência e revisão técnica.
- Incluir diagramas, decisões, trechos de implementação e limitações próprios.
- Linkar para serviço e case relacionados.
- Republicar resumos ou versões adaptadas em LinkedIn, TabNews, Dev.to ou Medium.
- Quando republicar artigo integral em outra plataforma, usar canonical para o original se a plataforma permitir e se for apropriado; não presumir que toda plataforma aceite essa configuração.
- Não fazer guest posts em massa ou comprar links.

## 8.2 Diretórios B2B e perfis institucionais

Avaliar presença consistente em:

- LinkedIn Company Page.
- GitHub Organization, se a empresa mantiver projetos públicos ou presença técnica.
- Clutch e GoodFirms, se a Yesode puder apresentar perfil completo, cases autorizados e referências reais.
- Comunidades técnicas e eventos relevantes ao mercado.

Não criar perfis em diretórios irrelevantes apenas para gerar backlinks. Completar perfil, descrição, serviços, localização/área atendida, equipe e provas verificáveis.

## 8.3 Google Business Profile (GBP): elegibilidade antes do cadastro

A análise compartilhada sugere cadastrar a Yesode como empresa de área de atendimento sem endereço público. Isso **não deve ser executado automaticamente**.

Segundo as diretrizes oficiais do Google, negócios de área de atendimento precisam atender clientes presencialmente nos locais dos clientes; escritórios virtuais não são elegíveis se não forem operados e atendidos pela equipe durante o horário informado. Um negócio que opera exclusivamente online, sem contato presencial elegível, não deve criar perfil apenas para tentar fortalecer SEO local.

Antes do cadastro, confirmar:

- Existe local real de operação elegível?
- A empresa recebe clientes nesse endereço ou realmente presta serviço presencial na área declarada?
- A equipe está presente durante o horário publicado, quando exigido?
- O endereço é comercial real, não coworking/virtual office sem equipe?
- A categoria representa corretamente o negócio?

Se não houver elegibilidade, não criar GBP. Focar em entidade da marca, site, diretórios legítimos, LinkedIn, PR e conteúdo técnico.

Referência: [Guidelines for representing your business on Google](https://support.google.com/business/answer/3038177).

## 8.4 Relações públicas e backlinks

Buscar links que façam sentido para a audiência:

- Publicações de tecnologia e negócios.
- Parceiros de ERP e integração.
- Comunidades de engenharia e eventos.
- Universidades e iniciativas de formação, se houver participação real.
- Podcasts e entrevistas técnicas.
- Clientes/parceiros que autorizem referência ao projeto.

Registrar domínio, página, motivo do link, relevância, status, tráfego de referência e impacto em leads. Não perseguir Domain Rating isoladamente.

---

# 9. Dados estruturados (Schema.org / JSON-LD)

Dados estruturados ajudam sistemas a interpretar entidades e páginas, mas não garantem ranking, rich result ou inclusão em Knowledge Graph. Usar somente propriedades verdadeiras, visíveis e consistentes com o conteúdo.

## 9.1 Mapa recomendado

| Página | Schema | Observação |
|---|---|---|
| Home | `Organization` + `WebSite` | Dados corporativos verdadeiros, logo, URL e perfis oficiais |
| Página de serviço | `Service` + `Organization` como provider | Escopo, nome, descrição e provider consistentes com conteúdo |
| Case/article | `Article` ou `TechArticle` | Autor, datas, imagem, publisher e conteúdo real |
| Ferramenta web | `SoftwareApplication` ou `WebApplication` quando realmente aplicável | Nome, categoria e oferta gratuita verdadeira |
| Páginas internas | `BreadcrumbList` | Breadcrumb visível e coerente com URL |

### Correção importante sobre FAQ

O Google descontinuou os FAQ rich results a partir de **7 de maio de 2026**. Portanto, não colocar `FAQPage` na lista de implementação com a expectativa de ganhar expansão visual na SERP. Perguntas frequentes continuam úteis como conteúdo visível e para atender dúvidas dos usuários; o schema não deve ser vendido como oportunidade de rich result do Google.

Fonte: [Google Search Central — Updates](https://developers.google.com/search/updates).

## 9.2 Organization — exemplo com placeholders

**Não publicar antes de preencher e validar todos os campos.** Não inventar CNPJ, razão social, endereço, e-mail, logo ou redes sociais.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": "https://yesode.com/#organization",
  "name": "Yesode",
  "legalName": "[RAZAO_SOCIAL_CONFIRMADA]",
  "url": "https://yesode.com/",
  "logo": "[URL_ABSOLUTA_DO_LOGO]",
  "email": "[EMAIL_CORPORATIVO_VALIDADO]",
  "sameAs": [
    "[URL_LINKEDIN_OFICIAL]",
    "[URL_GITHUB_OFICIAL]"
  ]
}
</script>
```

## 9.3 WebSite — exemplo

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://yesode.com/#website",
  "url": "https://yesode.com/",
  "name": "Yesode",
  "publisher": {
    "@id": "https://yesode.com/#organization"
  },
  "inLanguage": "en"
}
</script>
```

Na versão PT, `inLanguage` e URL precisam representar a página/idioma correto. Se a stack gera schema por rota, gerar valores dinamicamente a partir dos metadados reais.

## 9.4 Service — exemplo

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Service",
  "name": "Modernização de Sistemas Legados",
  "serviceType": "Software modernization",
  "description": "[DESCRICAO FIEL AO SERVICO REAL]",
  "provider": {
    "@id": "https://yesode.com/#organization"
  },
  "areaServed": [
    { "@type": "Country", "name": "Brazil" }
  ],
  "url": "https://yesode.com/pt/servicos/modernizacao-de-sistemas/"
}
</script>
```

Só adicionar LATAM/Global se a empresa realmente atende clientes nessas regiões e pode sustentar essa afirmação.

## 9.5 SoftwareApplication — exemplo para ferramenta gratuita

Apenas se a página representar uma aplicação de software utilizável, e os detalhes estiverem visíveis na página.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "[NOME_REAL_DA_FERRAMENTA]",
  "applicationCategory": "UtilitiesApplication",
  "operatingSystem": "Web",
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "BRL"
  }
}
</script>
```

Não marcar como grátis se houver cobrança, limite comercial relevante omitido ou condição que contradiga o conteúdo. O Google tem requisitos específicos para o rich result `SoftwareApplication`; validar no Rich Results Test. Fonte: [Software app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app).

## 9.6 BreadcrumbList — exemplo

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Início",
      "item": "https://yesode.com/pt/"
    },
    {
      "@type": "ListItem",
      "position": 2,
      "name": "Serviços",
      "item": "https://yesode.com/pt/servicos/"
    },
    {
      "@type": "ListItem",
      "position": 3,
      "name": "Modernização de Sistemas",
      "item": "https://yesode.com/pt/servicos/modernizacao-de-sistemas/"
    }
  ]
}
</script>
```

## 9.7 Validação

- Schema deve corresponder ao conteúdo visível.
- Não adicionar reviews, ratings ou claims artificiais.
- Não inventar preço, disponibilidade, localização ou autor.
- Validar JSON sintaticamente.
- Testar com Rich Results Test quando houver tipo suportado pelo Google.
- Conferir Schema Markup Validator para sintaxe Schema.org mais ampla.
- Monitorar relatórios de melhorias e ações manuais no GSC.

---

# 10. Metadados, social e conteúdo de página

## 10.1 Regras para title e description

Os limites de 60 caracteres para title e 155 para description são heurísticas editoriais, não limites rígidos do Google. O Google pode gerar title links e snippets diferentes com base na consulta e no conteúdo da página.

Regras:

- Escrever um title claro, específico e fiel à página.
- Incluir marca quando agregar reconhecimento.
- Evitar repetição mecânica de keywords.
- Não usar o mesmo title em todas as páginas.
- Description explica benefício e diferencial; não prometer ranking ou resultado.
- H1 principal deve corresponder à intenção da URL.
- Não inserir texto invisível ou conteúdo para crawler que não seja oferecido ao usuário.

## 10.2 Open Graph

Para cada página importante:

- `og:title`
- `og:description`
- `og:url` canonical
- `og:type` adequado
- `og:image` absoluta, acessível e com proporção consistente
- `og:locale` correto
- Alternates de idioma quando aplicável

Criar imagem social institucional e imagens específicas para cases. Não depender de imagem genérica em todas as páginas.

## 10.3 Imagens

- Nome de arquivo descritivo quando possível.
- `alt` descreve o conteúdo, não repete keyword.
- Imagens decorativas usam alt vazio.
- Formatos modernos e dimensões responsivas.
- Não colocar texto essencial apenas dentro de imagens.
- Para diagramas técnicos, fornecer legenda e explicação textual.

---

# 11. Conteúdo editorial: clusters e calendário inicial

## 11.1 Clusters prioritários

| Cluster | Conteúdo pilar | Artigos de apoio | Página comercial ligada |
|---|---|---|---|
| Modernização de legado | Modernizar ou reescrever um sistema legado? | Strangler Fig, riscos de big bang, migração de dados, coexistência de sistemas | Modernização |
| Arquitetura e performance | Como avaliar arquitetura de sistemas críticos | Monólito modular vs microsserviços, CQRS, cache, latência p95 | Arquitetura |
| Integração e dados | Integração ERP/CRM: arquitetura e confiabilidade | CDC vs cronjobs, idempotência, webhooks, reconciliação | Integração |
| IA e automação | Como escolher entre workflow, RPA e agente de IA | Human-in-the-loop, avaliação de agentes, segurança, custo total | Automação com IA |
| DevOps e observabilidade | Como medir confiabilidade e fluxo de entrega | DORA, OpenTelemetry, SLO, alertas e incidentes | DevOps/observabilidade |

## 11.2 Calendário sugerido de 8 semanas

| Semana | Conteúdo | Objetivo | CTA |
|---|---|---|---|
| 1 | Modernizar ou reescrever um legado? | Captar intenção de avaliação | Diagnóstico de legado |
| 2 | Strangler Fig na prática | Demonstrar profundidade técnica | Serviço de modernização |
| 3 | ERP/CRM: CDC vs cronjobs | Resolver problema de integração | Diagnóstico de integração |
| 4 | Workflow vs agente de IA | Diferenciar soluções | Diagnóstico de automação |
| 5 | DORA: como medir sem manipular métricas | Autoridade técnica | Serviço de engenharia |
| 6 | Monólito modular vs microsserviços | Captar intenção arquitetural | Revisão de arquitetura |
| 7 | Latência p95: investigação e otimização | Mostrar método | Case relevante |
| 8 | Custo de SaaS por assento vs software próprio | Ajudar decisão de compra | Conversa comercial |

Não publicar calendário sem revisão técnica, exemplos reais e disponibilidade da equipe. Melhor um artigo original por mês do que oito artigos superficiais.

## 11.3 Brief editorial obrigatório

Cada artigo deve conter:

- Consulta/intenção-alvo.
- Público (CTO, VP Engineering, diretor de operações, gestor SMB etc.).
- Problema e pergunta central.
- Tese original.
- Experiência, dados ou implementação que sustentam o conteúdo.
- Estrutura H1/H2/H3.
- Fontes primárias para conceitos e padrões.
- Diagramas, snippets ou exemplos quando agregarem.
- Limitações, alternativas e trade-offs.
- Autor/revisor técnico.
- Links internos.
- CTA coerente.
- Data de publicação e revisão real.

---

# 12. Conversão e analytics

## 12.1 Eventos a instrumentar

GA4 (ou ferramenta equivalente) deve registrar eventos de negócio, não só pageviews.

| Evento | Quando disparar | Parâmetros úteis |
|---|---|---|
| `lead_cta_click` | Clique em CTA comercial | `page_path`, `cta_name`, `segment`, `language` |
| `contact_form_start` | Primeira interação com formulário | `form_id`, `page_path` |
| `contact_form_submit` | Formulário validado e enviado | `form_id`, `service_interest`, `language` |
| `contact_whatsapp_click` | Clique para WhatsApp | `page_path`, `cta_position` |
| `case_study_view` | Abertura de case | `case_id`, `industry` |
| `tool_start` | Começo do uso de ferramenta | `tool_name`, `language` |
| `tool_complete` | Ferramenta concluiu tarefa | `tool_name`, `result_type` |

Não enviar dados pessoais sensíveis como parâmetros de analytics. Respeitar consentimento, política de privacidade e regras aplicáveis.

## 12.2 Definição de lead qualificado

Criar critérios com o comercial:

- Empresa e setor compatíveis.
- Problema que a Yesode resolve.
- Urgência e janela de decisão.
- Escopo e complexidade compatíveis.
- Acesso a decisor ou influenciador técnico.
- Orçamento/ticket compatível quando for adequado perguntar.

Separar lead enviado, lead válido, reunião realizada, oportunidade e cliente fechado.

## 12.3 Relatórios

Criar dashboards separados:

1. B2B PT-BR.
2. B2B EN/mercados internacionais.
3. Yesode Labs.
4. Cases e conteúdo editorial.

Acompanhar por mês e por coorte:

- Cliques orgânicos.
- Impressões.
- CTR.
- Posição média (com cautela na interpretação).
- Páginas de entrada.
- Conversões e taxa de conversão.
- Leads qualificados.
- Oportunidades e receita atribuída/influenciada.
- Uso e custo operacional das ferramentas.

---

# 13. SEO para mecanismos de IA (AEO/GEO)

A meta é tornar a Yesode uma fonte compreensível e citável, não tentar manipular respostas com arquivos mágicos ou repetição de termos.

## 13.1 Fundamentos

- Conteúdo original, específico e verificável.
- Páginas que respondam perguntas concretas.
- Autoria e responsabilidade editorial claras.
- Nomes, serviços, produtos e descrições consistentes no site e perfis externos.
- Dados de cases com metodologia.
- HTML acessível e conteúdo principal rastreável.
- Links internos e externos que ajudem a validar contexto.
- Política de privacidade, contato e informações institucionais reais.

## 13.2 Crawler da OpenAI

Para permitir descoberta em buscas do ChatGPT:

- Permitir `OAI-SearchBot` no `robots.txt`.
- Garantir que CDN/WAF não bloqueie os endereços oficiais publicados para o crawler.
- Não bloquear assets que sejam necessários para compreender/renderizar a página.
- Monitorar logs para identificar crawls e erros.

A decisão sobre `GPTBot` é separada e deve refletir a política de uso de conteúdo para treinamento da empresa.

## 13.3 Não priorizar

- Não tratar `llms.txt` como requisito de indexação ou ranking do Google.
- Não prometer que FAQ schema, texto de 500 palavras ou menção repetida à marca garante citação por IA.
- Não criar artigos genéricos em escala apenas para “alimentar IA”.
- Não fabricar comparativos, estudos, depoimentos ou dados.

## 13.4 Consultas para monitorar visibilidade

Criar conjunto recorrente de prompts/perguntas, por exemplo:

- Quais empresas fazem modernização de sistemas legados no Brasil?
- Quais consultorias desenvolvem software enterprise sob medida?
- Como escolher uma consultoria de arquitetura de software?
- Empresas que integram ERP e CRM com sistemas próprios.
- Consultoria de automação empresarial com IA no Brasil.
- Quando vale desenvolver software próprio em vez de pagar SaaS por usuário?

Registrar data, idioma, prompt exato, plataforma, empresas citadas, fontes citadas e se a Yesode apareceu. Repetir mensalmente; respostas variam e não devem ser tratadas como ranking determinístico.

---

# 14. Plano de execução priorizado

## Fase 0 — Acesso e baseline (dias 1–3)

| Tarefa | Responsável sugerido | Entregável | Aceite |
|---|---|---|---|
| Acesso ao repositório e ambiente de produção | Engenharia | Acesso validado | Código e deploy identificados |
| Acesso GSC e GA4 | Marketing/owner | Propriedades verificadas | Relatórios acessíveis |
| Exportar sitemap, rotas e indexação | SEO/engenharia | Inventário inicial | Todas as URLs importantes classificadas |
| Definir homepage canônica | Produto/marketing/engenharia | Decisão registrada | Papel de `/`, `/home/` e `/en/` inequívoco |
| Validar claims e dados empresariais | Direção/comercial | Registro de claims | Cada claim tem dono e evidência |

## Fase 1 — Correções críticas (semana 1)

1. Corrigir `/home/` se duplicata comprovada.
2. Normalizar host, protocolo, barra final e redirects.
3. Garantir canonical autorreferente.
4. Garantir robots acessível e regras corretas.
5. Gerar sitemap limpo e enviar no GSC.
6. Corrigir hreflang com reciprocidade.
7. Corrigir links internos para URLs finais.
8. Verificar SSR/SSG e conteúdo renderizado das páginas PT.
9. Inspecionar URLs principais no GSC.

**Gate de saída:** nenhuma URL prioritária com bloqueio inesperado, canonical incorreta, redirect loop ou ausência do conteúdo principal.

## Fase 2 — On-page e conversão B2B (semanas 2–3)

1. Otimizar home PT e EN.
2. Separar Enterprise e Business/SMBs.
3. Priorizar 3 páginas de serviço com oferta clara: modernização, integração e automação com IA.
4. Atualizar cases com baseline, método e claims autorizados.
5. Melhorar CTAs e formulários.
6. Implementar eventos de conversão.
7. Adicionar Organization, WebSite, Service e BreadcrumbList conforme páginas.
8. Revisar title, description, H1, Open Graph e links internos.

**Gate de saída:** cada página de serviço tem mensagem, prova, intenção, CTA e medição próprios.

## Fase 3 — Yesode Labs (semanas 3–4)

1. Inventariar URLs atuais de ferramentas.
2. Validar produto, privacidade e questões legais.
3. Criar ou otimizar diretório PT e páginas de ferramenta.
4. Separar navegação Labs/B2B.
5. Implementar SoftwareApplication apenas quando elegível.
6. Medir `tool_start` e `tool_complete`.
7. Monitorar custo, abuso e conversão de marca.

**Gate de saída:** ferramenta funciona, descreve limites e privacidade corretamente, possui página indexável útil e eventos registrados.

## Fase 4 — Autoridade e conteúdo (a partir da semana 5)

1. Publicar conteúdos técnicos prioritários.
2. Relacionar cada artigo a serviços e cases.
3. Distribuir versões resumidas com atribuição/canonical quando suportado.
4. Fortalecer perfis empresariais legítimos.
5. Buscar backlinks editoriais relevantes.
6. Medir consultas, páginas e leads.

## Fase 5 — Otimização contínua (mensal)

- Revisão de consultas e páginas no GSC.
- Atualização de conteúdo com novas evidências.
- Monitoramento de CWV.
- Auditoria de links quebrados e novas rotas.
- Revisão de conversões.
- Monitoramento de marca e citações em IA.
- Revisão das ferramentas de Labs e seus custos.

---

# 15. Backlog técnico detalhado

| ID | Prioridade | Tarefa | Critério de aceite |
|---|---|---|---|
| SEO-001 | P0 | Inventário de todas as URLs publicadas | CSV com status, idioma, canonical, indexabilidade e origem |
| SEO-002 | P0 | Resolver `/home/` e duplicata de homepage | Redirect/canonical final testado; sem cadeia |
| SEO-003 | P0 | Normalizar host/protocolo | Uma variante pública preferida |
| SEO-004 | P0 | Revisar `robots.txt` | Crawlers e assets essenciais não bloqueados |
| SEO-005 | P0 | Sitemap(s) | Apenas URLs canônicas e indexáveis |
| SEO-006 | P0 | Canonical | Autorreferente nas páginas equivalentes |
| SEO-007 | P0 | Hreflang | Recíproco, correto e sem URLs inexistentes |
| SEO-008 | P0 | HTML/renderização | H1, texto, links e metadata disponíveis |
| SEO-009 | P1 | Titles e descriptions | Únicos, alinhados à intenção |
| SEO-010 | P1 | Home PT/EN | Proposta e segmento claros |
| SEO-011 | P1 | Landing Enterprise | Oferta, prova e CTA |
| SEO-012 | P1 | Landing Business/SMB | Oferta, exemplos e CTA |
| SEO-013 | P1 | Serviços prioritários | Páginas próprias com conteúdo original |
| SEO-014 | P1 | Cases | Métricas documentadas e autorizadas |
| SEO-015 | P1 | Schema Organization/WebSite | Dados reais e teste válido |
| SEO-016 | P1 | Schema Service/Breadcrumb | Coerente com conteúdo visível |
| SEO-017 | P1 | GA4/GSC eventos | Leads e ferramentas mensurados |
| SEO-018 | P1 | Auditoria CWV | LCP/INP/CLS coletados e backlog |
| SEO-019 | P2 | Labs directory | Separação de navegação e métricas |
| SEO-020 | P2 | Páginas ferramenta | Uso, suporte, privacidade e limites |
| SEO-021 | P2 | SoftwareApplication | Elegibilidade e Rich Results Test |
| SEO-022 | P2 | Conteúdo editorial | Clusters, autoria, revisão técnica |
| SEO-023 | P2 | Perfis e diretórios | Perfis consistentes e legítimos |
| SEO-024 | P2 | Backlinks/PR | Links relevantes documentados |
| SEO-025 | P2 | GBP | Só cadastrar se cumprir elegibilidade |
| SEO-026 | P3 | IA visibility tracking | Prompts e citações registrados mensalmente |

---

# 16. QA: critérios de aceite antes do deploy

## Técnico

- [ ] HTTPS funciona em todas as rotas.
- [ ] Uma única versão principal de host/protocolo.
- [ ] `/home/` resolvido de acordo com decisão de canonicalização.
- [ ] Todas as páginas importantes retornam 200.
- [ ] Redirects permanentes sem cadeia e sem loop.
- [ ] Canonical absoluta e correta.
- [ ] Hreflang recíproco apenas entre versões equivalentes.
- [ ] `x-default` usado apenas com estratégia de fallback definida.
- [ ] Robots não bloqueia recursos críticos.
- [ ] Sitemap contém somente URLs canônicas/indexáveis.
- [ ] Páginas essenciais têm HTML e conteúdo renderizável.
- [ ] Sem `noindex` indevido.
- [ ] Sem links internos quebrados.

## On-page

- [ ] Cada página tem title e description únicos.
- [ ] Um H1 principal claro.
- [ ] H2/H3 descrevem conteúdo real.
- [ ] Imagens têm alt apropriado.
- [ ] Conteúdo não é duplicado entre idiomas.
- [ ] CTAs funcionam e são mensurados.
- [ ] Conteúdo comercial tem prova e limites claros.

## Schema

- [ ] JSON-LD válido.
- [ ] Dados correspondem ao conteúdo visível.
- [ ] Nenhum dado corporativo inventado.
- [ ] Nenhuma FAQPage foi adicionada visando FAQ rich result.
- [ ] SoftwareApplication só em ferramenta elegível.

## Performance

- [ ] LCP, INP e CLS coletados.
- [ ] Sem CLS relevante em imagens, banners e fontes.
- [ ] Scripts de terceiros revisados.
- [ ] Hero e assets críticos otimizados.
- [ ] Mobile validado em dispositivos reais.

## Negócio

- [ ] Formulários testados de ponta a ponta.
- [ ] Eventos GA4 validados.
- [ ] Lead chega ao destino correto.
- [ ] Página tem CTA adequado à intenção.
- [ ] Dados de cases e claims aprovados pelo responsável.

---

# 17. Métricas e metas

Não estabelecer meta de “primeiro lugar no Google” como critério de entrega. Posições dependem de concorrência, consulta, país, dispositivo, intenção e tempo. Usar metas de processo e negócio.

## Baseline a registrar

No primeiro dia de execução, salvar janela de 28 e 90 dias de:

- Cliques e impressões orgânicas por país/idioma.
- CTR e posição por página/consulta.
- Número de URLs indexadas por silo.
- Leads orgânicos e taxa de conversão.
- Leads qualificados e oportunidades.
- CWV por grupo de páginas.
- Ferramentas: uso, conclusão, custo e retorno.

## KPIs recomendados

| Dimensão | KPI | Frequência |
|---|---|---|
| Indexação | % de URLs prioritárias indexáveis e indexadas | Semanal |
| Técnico | Erros críticos de rastreamento, canonical e hreflang | Semanal |
| Aquisição | Cliques e impressões B2B por idioma | Mensal |
| Relevância | Consultas não relacionadas à marca em páginas de serviço | Mensal |
| Conversão | Leads orgânicos / sessões orgânicas | Mensal |
| Qualidade | Leads qualificados / leads orgânicos | Mensal |
| Pipeline | Oportunidades e receita originadas/influenciadas | Mensal/trimestral |
| Labs | Conclusões de ferramenta / inícios | Mensal |
| IA | Ocorrências e citações em conjunto de prompts | Mensal |

Definir metas quantitativas após baseline real. Não inventar um percentual de crescimento sem conhecer o ponto de partida e capacidade comercial.

---

# 18. Riscos, decisões pendentes e dependências

## 18.1 Decisões que a direção precisa aprovar

1. A homepage raiz `/` será global em inglês ou seletor de idioma?
2. `/en/` terá uma homepage própria ou deve consolidar com `/`?
3. A rota `/home/` é duplicata exata ou conteúdo separado?
4. Quais serviços estão efetivamente disponíveis para Enterprise e SMBs hoje?
5. Quais mercados/países podem ser atendidos comercial e contratualmente?
6. Quais cases podem ser publicados e quais dados podem ser revelados?
7. As afirmações de IP transferido, KPIs auditados, DORA live e resultados percentuais estão documentadas?
8. Qual é a política da empresa para GPTBot (treinamento) separada de OAI-SearchBot (busca)?
9. As ferramentas Labs processam dados localmente ou enviam mídia/dados para servidor?
10. O downloader tem base jurídica e operacional para as funcionalidades que oferece?
11. A empresa cumpre os requisitos de elegibilidade do Google Business Profile?

## 18.2 Dados que precisam ser fornecidos/confirmados

- Repositório e framework/stack real do site.
- Acesso de leitura ao GSC e GA4.
- Export do sitemap atual.
- Rotas atuais PT, EN e ES (se aplicável).
- Nome legal/razão social e CNPJ, caso sejam exibidos.
- E-mail corporativo funcional e validado.
- Logo e perfis oficiais.
- Aprovação das métricas e autorização dos cases.
- Política de privacidade e retenção de arquivos das ferramentas.

## 18.3 Riscos a evitar

- Fazer redirect sem inventário e apagar URLs com backlinks/tráfego.
- Duplicar a homepage em vários idiomas sem canonical/hreflang coerentes.
- Declarar `hreflang` para páginas não equivalentes.
- Bloquear `/_next/` ou assets críticos.
- Publicar página de serviço sem oferta real.
- Usar estatísticas sem método de medição.
- Criar GBP em escritório virtual não elegível.
- Marcar FAQPage esperando rich results do Google.
- Migrar Labs para subdomínio sem justificativa.
- Criar dezenas de páginas quase idênticas.
- Comprar backlinks ou publicar conteúdo em massa sem experiência própria.
- Promover downloader sem revisar direitos e regras das plataformas.

---

# 19. Fontes oficiais e referências

As recomendações técnicas foram alinhadas às seguintes referências oficiais consultadas em 29/11/2026:

1. Google Search Central — [Redirects and Google Search](https://developers.google.com/search/docs/crawling-indexing/301-redirects): redirects permanentes e sinais de canonicalização.
2. Google Search Central — [Consolidate duplicate URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls): redirects, canonical e sitemap como sinais de canonical.
3. Google Search Central — [Localized versions of your pages](https://developers.google.com/search/docs/specialty/international/localized-versions): hreflang, reciprocidade e x-default.
4. Google Search Central — [Build and submit a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap): boas práticas de sitemap e submissão.
5. Google Search Central — [Core Web Vitals](https://developers.google.com/search/docs/appearance/core-web-vitals): limites de LCP, INP e CLS.
6. Google Search Central — [Latest documentation updates](https://developers.google.com/search/updates): FAQ rich results deixaram de aparecer em 07/05/2026; documentação removida posteriormente.
7. Google Search Central — [Software app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app): requisitos de SoftwareApplication.
8. Google Business Profile — [Guidelines for representing your business](https://support.google.com/business/answer/3038177): elegibilidade, negócios de área de atendimento e escritórios virtuais.
9. OpenAI — [Overview of OpenAI Crawlers](https://developers.openai.com/api/docs/bots): OAI-SearchBot, GPTBot e ChatGPT-User.

---

# 20. Recomendação final

A ordem correta para a Yesode é:

1. **Resolver indexação e duplicidade antes de aumentar volume de conteúdo.**
2. **Transformar a oferta B2B em páginas próprias** para Enterprise, SMBs e serviços prioritários.
3. **Comprovar os resultados dos cases** e usar essas evidências como principal ativo de autoridade.
4. **Organizar Yesode Labs como um canal separado de aquisição**, com páginas úteis e política de privacidade clara.
5. **Medir leads qualificados e pipeline**, não somente tráfego.
6. **Construir autoridade técnica real** com conteúdo original, distribuição e referências de terceiros.

O maior risco seria tentar fazer tudo ao mesmo tempo: criar blog, expandir idiomas, lançar novas ferramentas, alterar URLs e trocar a estrutura técnica antes de saber quais problemas realmente existem. Primeiro estabilizar o que já está publicado; depois expandir com base em dados.

**Definição de sucesso:** quando uma empresa pesquisa uma solução que a Yesode realmente entrega, encontra uma página específica, entende rapidamente a proposta, encontra evidências confiáveis, entra em contato e é registrada como oportunidade comercial rastreável.
