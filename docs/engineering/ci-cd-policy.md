# Política de CI/CD — Yesode

## Princípios

A main é protegida: aprovação humana independente, integração contínua verde e
rastreabilidade por commit. Qualidade é baseada em regras de negócio e risco, não
na quantidade de jobs. A CI de um PR não publica, implanta nem cria candidatos
de release desnecessariamente.

## Perfis de validação

| Gate | Lean | Core | Critical |
|---|---|---|---|
| Build, análise estática e testes de negócio | Obrigatório | Obrigatório | Obrigatório |
| Testes de arquitetura | Conforme perfil | Obrigatório | Obrigatório |
| Testes de integração | Conforme risco | Obrigatório em adaptadores críticos | Obrigatório |
| Análise de dependências e segredos | Obrigatório | Obrigatório | Obrigatório |
| Homologação independente | Conforme risco | Conforme risco | Obrigatório |
| Evidências de release verificáveis | Conforme risco | Conforme risco | Obrigatório |

Critical é uma classificação de risco de entrega, complementar aos perfis
arquiteturais Lean e Core, não uma arquitetura adicional. Identity, Shield e
Release Agent são Critical. Cada repositório deve registrar seu perfil e suas
exceções justificadas.

## Etapas

1. **PR:** lint, build, testes e segurança. Cancelar execuções substituídas;
   evitar workflows de push de feature duplicados. Não enviar binários de release.
2. **Merge à main:** verificar a revisão integrada. Para projetos críticos,
   preparar o candidato exato testado, com manifesto, integridade e proveniência.
3. **Homologação:** executar verificações live em ambiente isolado, sem acesso de
   código não aprovado a credenciais ou à produção.
4. **Promoção:** aprovar o candidato exato e verificar assinatura e digest;
   publicar somente após gates bem-sucedidos. Health checks e rollback.
5. **Retenção:** manter evidências necessárias à investigação e releases ativas;
   aplicar retenção a artefatos temporários. Não remover logs ou evidências
   para economizar espaço sem política aprovada.

A seleção por paths só será introduzida se houver matriz explícita de impacto,
teste de dependências compartilhadas e gate agregado fail-closed. Não é permitido
pular testes críticos por uma heurística não verificada. Os gates de main não
devem ser cancelados por novos commits de PR.

## Aplicação inicial

- Identity: PR valida sem upload de candidatos; main continua exigindo o
  manifesto dos artefatos testados. Armazenamento definitivo depende de
  homologação própria.
- Release Agent: remover execução duplicada de push em feat/fix e manter todos
  os checks de PR e main.
- Este repositório: manter build, lint, typecheck, testes, i18n e GEO; cancelar
  apenas CI de PR substituída.
- Agenda SaaS: CI existente já usa backend/frontend e integração PostgreSQL
  sem empacotamento de release; não criar etapas redundantes.

## Métricas e revisão

Medir duração e consumo por workflow, taxas de falhas e retrabalho de PR,
tamanho dos artefatos e indicadores DORA/SPACE no nível de equipe/produto.
Revisar mensalmente e evitar rankings individuais. Não estabelecer valores
artificiais para tempo e cobertura sem baseline e risco de negócio.
