# Payments Research & Feasibility — No Implementation (WP9 / Phase 9)

**Date:** 2026-12-13  
**Status:** Exploratory architecture and regulatory feasibility only. **No provider contracts, real transactions, fund custody, PAN/CVV storage, financial accounts, or payment code in this PR.**  
**Budget:** \$0 additional recurring cost.

---

## 1. Regulated Roles & Brazilian Legal Gate

Under Brazilian Law 12.865/2013 and Banco Central do Brasil (BCB) regulations, roles must be separated explicitly before any commercial launch:

| Role | Description | Yesode Target Posture |
|---|---|---|
| **Subcredenciador / Facilitador / Gateway** | Integrates merchant to acquirers/Pix PSPs; may or may not touch settlement flow | **Preferred initial path (pure orchestration / direct settlement)** — merchant settles directly with regulated PSP |
| **Instituição de Pagamento (IP)** | Holds payment accounts, issues instruments, settles funds; subject to BCB authorization thresholds | **Avoid** — do not custody funds or operate payment accounts |
| **Iniciador de Transação de Pagamento (ITP)** | Open Finance payment initiation without holding funds; requires BCB authorization | **Not in scope** unless explicitly licensed or delegated to licensed ITP partner |

**Legal gate:** Brazilian counsel must review Law 12.865/2013, BCB Resolution 80/2021 (and updates), Pix regulation (BCB Resolution 1/2020), LGPD (Law 13.709/2018), CDC, and PLD/FTP obligations before signing any PSP agreement or enabling checkout.

---

## 2. Payment Methods & Technical Requirements

1. **Pix (dynamic QR + copy-and-paste):**
   - Partner PSP issues dynamic QR with `txid`, explicit expiration, and `endToEndId` reconciliation.
   - Support asynchronous webhook confirmation + active polling fallback for timed-out webhooks; never assume timeout = failure.
2. **Boleto / Bank Slip:**
   - Partner-registered boleto with `nosso_numero`, due date, and D+1/D+2 settlement webhook reconciliation.
3. **Credit / Debit Cards:**
   - **Hosted Checkout or PSP Tokenization SDK only** (PCI DSS SAQ-A scope target). Never handle, log, or transmit raw PAN, CVV, or track data through Yesode servers.
   - Require 3DS 2.x where supported, idempotency keys on charge/capture/refund requests, and dispute/chargeback webhook state machine.

---

## 3. Architecture Principles (Future Implementation)

- **Idempotency & State Machine:** `created -> pending -> authorized -> paid | failed | expired | refunded | disputed`.
- **Ledger & Minor Units:** Store all monetary values as integer minor units (e.g. `cents` BIGINT) + ISO-4217 currency code (aligns with existing `Money` Value Object in `apps/console`).
- **Signed Webhooks:** Verify HMAC/asymmetric signature + timestamp tolerance, deduplicate by `(provider, event_id)` in an inbox table before state transition.
- **Reconciliation:** Scheduled job comparing PSP settlement reports against internal `receivables` / `financial_transactions`.

---

## 4. Provider Comparison Criteria (To Be Verified Against Official Terms)

Before selecting a PSP for **Fluxo** or **Portal**, evaluate candidates (e.g., Stripe Brazil, Pagar.me, Asaas, Mercado Pago, Efí) using verified official documentation at decision time:
- Fixed monthly fee (must fit budget; avoid fixed minimums during beta).
- Per-transaction fee & settlement delay (`D+0`/`D+1` Pix, `D+14`/`D+30` card), chargeback fee.
- Direct merchant split vs marketplace custody restrictions.
- Webhook reliability, sandbox parity, idempotency key support, and LGPD DPA availability.

---

## 5. Go / No-Go Criteria

**Go requires:** (1) Legal sign-off on non-custodial PSP model; (2) Verified official fee schedule & sandbox test; (3) Signed webhook + reconciliation design review; (4) Explicit owner approval.

**Sources:** https://www.bcb.gov.br/estabilidadefinanceira · https://www.bcb.gov.br/estabilidadefinanceira/pix · https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm · https://www.pcisecuritystandards.org/ · https://www.gov.br/anpd/
