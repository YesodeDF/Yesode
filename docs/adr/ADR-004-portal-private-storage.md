# ADR-004 — Storage Privado e Versionamento de Entregáveis

- **Status:** Aceito
- **Contexto:** Clientes precisam baixar entregáveis liberados sem que arquivos fiquem em buckets públicos ou possam ser acessados por terceiros que conheçam um ID ou URL.
- **Decisão:**
  1. Utilizar interface `PortalStorageProvider` com suporte a bucket privado S3-compatible / Cloudflare R2 e adaptador assinado local/memória para testes e Preview isolado.
  2. Gerar chaves internas não previsíveis (`org_<companyId>/proj_<projectId>/<uuid>`); nome original armazenado apenas como metadado escapado.
  3. Validar no backend: tamanho máximo **25 MB**, extensões permitidas (`pdf, png, jpg, jpeg, webp, docx, xlsx, pptx, csv, txt, md, zip`), verificação de magic bytes e bloqueio explícito de ativos executáveis/XSS (`html, htm, svg, js, mjs, exe, sh, bat`).
  4. Downloads ocorrem exclusivamente após validação server-side de `company_id` + `project_id` + `publish_status = 'published'`, gerando URL assinada temporária (TTL de 5 minutos) e registrando trilha em `client_portal.deliverable_downloads`.
- **Consequências:** Revisões não sobrescrevem versões aprovadas; URLs expiradas ou de outra organização retornam HTTP 403/404.
