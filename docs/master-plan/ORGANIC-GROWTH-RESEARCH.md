# Labs organic growth baseline and release gates

Date: 2026-12-13. Objective: top organic results, not paid acquisition. No ranking promise. English canonical URI segments; localized PT/EN/ES content. Existing localized URLs outside Labs require a separately audited redirect migration; do not erase existing search signals.

## Search discovery

Qualitative web discovery (not a reproducible Google SERP position report or search-volume measurement):
- YouTube download: https://dima.tools/youtube_downloader/pt/ and https://savetheclip.app/pt/youtube-downloader — platform-specific workflow and formats. Do not copy claims about quality, speed, unrestricted access or supported formats without functional evidence.
- Instagram/Reels: https://nabfox.com/pt-br/instagram-video-downloader/ and https://seguidoresbrasil.com.br/ferramentas/baixar-video-instagram/ — platform-specific instructions, clear limits and link-based UX.
- Pix: https://www.emitago.com.br/ferramentas/gerador-qr-code-pix and https://www.connectweek.com.br/ferramenta/gerador-qr-code-pix — fixed/open amounts, copy-and-paste and printable output as potential differentiators.

No verified keyword volume, rank or Google Search Console data was retrieved. Record per country/device/query after deployment. Do not create separate Reels/Shorts/MP3 pages unless a genuinely distinct, useful workflow is proven. Keep the Instagram/Reels workflow consolidated. Keep general media route for multi-platform intent. No doorway pages, purchased links, mass generated text or guaranteed ranking.

## Measurement

Use Search Console property for labs.yesode.com; submit sitemap only after review and deployment. Monitor clicks, impressions, CTR, position distributions, indexing exclusions and Core Web Vitals by canonical URL, query, device and market; annotate release dates. Define a 28-day baseline before setting numerical growth goals. Record anonymized successful tool usage, errors and costs, without collecting media URLs or payloads. Measure useful actions, not raw visits. Prioritize queries with impressions and achievable improvements. Earn citations through original engineering explanations and useful tools.

## Release gates

Validate actual initial HTML, unique titles, canonical/hreflang reciprocity, all sitemap URLs 200, nonexistent URLs 404, mobile and accessibility. Check deployed sitemap equals build artifact. Verify legitimate crawlers are not challenged. Media download operation is NOT certified: existing extraction uses non-official fallback providers, so validate platform terms, authorization, egress, third-party exposure, file limits and cost before promoting or deploying new media pages. No circumvention or new extraction providers in this phase.

References: https://developers.google.com/search/docs/essentials/spam-policies ; https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls ; https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap .

## Downloader terms & promotion decision (WP5 update)

- **YouTube Terms of Service (Permissions and Restrictions):** prohibit downloading content unless a download button or link is shown by YouTube for that content or expressly authorized.
- **Instagram Terms of Use:** prohibit automated scraping or downloading media without permission.
- Because `apps/labs` media extraction relies on uncertified non-official fallback providers, **do not promote** `youtube-video-downloader` or `instagram-video-downloader` in paid/external campaigns. Pending owner confirmation, recommend removing them from `sitemap.xml` (or applying `noindex` / permanent 301 redirect to official alternatives).

## Post-publish SEO, CWV & GEO monitoring plan

1. **Search Console & Bing Webmaster:** verify `yesode.com` and `labs.yesode.com`, submit `sitemap.xml` after release, monitor impressions, clicks, CTR, average position, and indexing exclusions by language (`/pt`, `/en`, `/es`).
2. **Core Web Vitals:** track lab LCP/CLS/INP via Lighthouse locally and compare against field CrUX data 28 days post-launch.
3. **GEO Benchmark:** re-run neutral PT/EN/ES prompts only with explicit budget approval; no paid OpenSEO or recurring AI API spend is authorized in this phase.
