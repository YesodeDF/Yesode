# Payments research — no implementation

Status: exploratory only. No provider contracts, real transactions, custody, card data, funds, financial accounts, production integration or authorization claims. Budget: no additional recurring cost.

Start with gateway/orchestration over a regulated PSP, direct settlement to the merchant, signed webhooks, reconciliation, idempotency, explicit state machine and integer minor-unit monetary amounts. Evaluate regulated roles separately; do not present Yesode as an authorized payment institution. Pix: partner dynamic QR, expiry, end-to-end reference and refunds. Boleto: partner issuance/registration, settlement and reconciliation. Cards: hosted checkout/tokenization; no PAN/CVV handling, review PCI DSS scope, 3DS, capture/refunds and disputes. Never blindly fail over a timed-out charge; reconcile ambiguous state first.

Legal feasibility gate: Brazilian counsel evaluates Lei 12.865/2013, applicable BCB resolutions, Pix participation rules, payment arrangements, LGPD, consumer obligations, PLD/FTP applicability, contract and data roles. Confirm current rules directly with Banco Central before design approval. PCI DSS current version and obligations depend on actual integration and acquirer. Separate countries and providers. No legal conclusion from this document.

Sources for next review: https://www.bcb.gov.br/estabilidadefinanceira ; https://www.bcb.gov.br/estabilidadefinanceira/pix ; https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm ; https://www.pcisecuritystandards.org/ ; https://www.gov.br/anpd/ .
