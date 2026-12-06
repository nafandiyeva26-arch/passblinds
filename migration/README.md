# WordPress replacement safeguards

The authorized public crawl on 2026-12-03 is recorded in
`legacy-inventory.json`. The live homepage, robots and sitemap returned 200;
the sitemap lists only the homepage. Navigation exposes a homepage alias,
section fragments and the catalog PDF. The linked same-domain JavaScript also
references a public thank-you page. Common WordPress sitemap discovery endpoints
returned 404. These responses do not establish the live site's implementation
or provide an exhaustive historical WordPress inventory.

`redirect-map.csv` now contains two verified permanent path redirects, five
client-only fragment mappings and two explicit unmapped decisions. It is an
inventory/review artifact, not executable configuration. Exact reviewed rules
are active in `public/.htaccess`; there are no blanket homepage redirects.
The new application has no WordPress runtime or database dependency.

## Verified decisions

| Legacy source (public HTTP 200) | New destination | Behavior |
| --- | --- | --- |
| `/index.html` | `/` | One-hop 301, including HTTP/www variants |
| `/assets/ourproducts/catalog.pdf` | `/passblinds-catalog.pdf` | One-hop 301; exact PDF SHA-256 matches; query preserved |
| `/#products` | `/#collection` | Client fragment normalization |
| `/#clinox-about` and `/#clinox-why-choose` | `/#approach` | Client fragment normalization to company/benefits section |
| `/#clinox-catalog-anchor` | `/#catalog` | Client fragment normalization |
| `/#clinox-contact` | `/#contact` | Client fragment normalization |
| `/#clinox-testimonial-2` | Unmapped | No equivalent reviews section; no invented reviews |
| `/thank-you.html` | Unmapped, new HTTP 404 | No standalone success page; never imply an unsent quote was received |

Fragments are not transmitted to Apache. Their CSV status is blank: they are
**not HTTP redirects**. `src/legacyFragments.ts` and the existing hash-scroll
hook normalize only verified equivalent sections, preserving the current path,
query and history state. Browser fragment preservation through a redirect is
expected for the PDF's `#page=2&view=FitH` parameters because the Location has no
fragment and the PDF bytes are identical; a real browser check remains required.
The versioned live PDF URL `?v=20260420` also returned 200 (HEAD); its query survives
the tested local 301. There are no separate product page URLs in the inspected
public navigation. Unlinked, historic, indexed media and deleted URLs still
need the exports below; absence from this crawl is not proof of nonexistence.

## Local HTTP validation

Native macOS `/usr/sbin/httpd` could not open the project configuration (EPERM),
including after an elevated retry. That is consistent with process/privacy
access restrictions; the exact macOS policy source was not established. No
privacy settings, SIP, TCC databases, ACLs or public project permissions were
weakened. A normal authorized Docker bind mount can read this same workspace.

The supported fallback uses the already cached `wordpress:6.8-php8.3-apache`
image strictly as Apache/PHP tooling: its entrypoint is replaced with Apache,
a custom configuration serves only this project's `dist`, and no WordPress
code/bootstrap is executed. No image is downloaded (`--pull=never`). The
container has network=none, no capabilities, no-new-privileges and the host
user's UID/GID. The repository is read-only except the ignored test-work directory.
Only loopback HTTP/HTTPS is used inside it. Private configuration and runtime
fixtures remain outside the test document root, use dummy values and fresh
storage per run. PHP mail/socket functions are disabled. No real email is possible.

`npm run test:routing` passed eight actual Apache HTTP integration tests on
Apache 2.4.65 / PHP 8.3.28, including PHP execution, not a static API denial.
`apache-http-results.json` records actual statuses and selected response headers.
The tests identified and fixed a real `/catalog` DirectorySlash redirect/loop:
`DirectorySlash Off` plus `RewriteOptions AllowNoSlash` allows the physical
catalog directory to be rewritten directly to its HTML. The rules keep indexes
disabled, and unknown paths still return 404. Cache-Control tables are normalized
for PHP and error documents to avoid duplicate conflicting headers.

Observed local responses: home/catalog 200, canonical/legacy redirects 301,
unknown pages/assets/API routes 404, private paths 403, API GET/HEAD/PUT/DELETE
405 with Allow: POST, invalid media type 415, malformed/invalid JSON fields 400,
wrong Origin 403, oversized body 413, and PDF range 206 with exactly 100 bytes.
HTML gzip, asset MIME types, security headers and cache policies passed. Brotli,
actual Hostinger/LiteSpeed settings and browser UI/CSP behavior are not verified.

The development catalog regression was also fixed: build-time prerendering now
uses `.tools/vite-prerender`, separate from the live Vite dependency cache, and
PageFlip/PDF.js are prebundled before first lazy navigation. With a local dev
server running, `npm run test:catalog:dev` checks catalog modules/PDF ranges and
runs a full production build while retaining the original dependency URL and
cache metadata. Both tests passed. This does not substitute for visual browser
checks, which remained unavailable through the browser-control tools.

## Complete the historical inventory later (owner-authorized access required)

1. Save the existing site's robots.txt and its referenced sitemap indexes and
   child sitemaps before replacement. Preserve exported URLs, status codes and
   canonical destinations. Do not assume a particular WordPress permalink format.
2. Ask the owner for a read-only WordPress export or an offline database export.
   Reconstruct published permalinks using the actual permalink settings,
   slugs, parents and taxonomy settings. Include attachment/media URLs and
   links used by campaigns. Database GUIDs alone are not verified permalinks.
   Keep database exports and customer/personal information outside this repo
   and outside the public document root. This is a migration inventory task;
   a database must not be added to the new application.
3. Export Google Search Console indexed-page, performance/page and external-link
   reports using the verified property. Combine with authorized access logs,
   analytics and a crawl of the old site. Sitemaps and Search Console exports
   may each be incomplete; deduplicate and reconcile the sources.

## Review the mapping before activation

CSV columns: `legacy_path` (exact old root-relative path, query rules documented
separately), `target_path` (verified relevant existing destination), `status`
(301 for an approved permanent move), `verified` (true only after review),
`source` (inventory evidence), and `notes` (intent and query-string handling).
Blank status denotes client-only fragment handling; 404 with a blank destination
denotes an intentionally unmapped removed page. Leave unverified rows inactive. The CSV is documentation, not executable routing
configuration; no build step reads or activates it.

Verify both the original URL and the destination, including case, percent
encoding, trailing slash and meaningful query parameters. Choose a destination
that actually preserves the old content's intent. The currently indexable app
routes are `/` and `/catalog`; relevant existing section fragments or unchanged
media files may be appropriate only after review. Do not redirect every deleted
page to the homepage. Unmatched URLs should retain a genuine 404 response;
explicit 410 decisions require a reviewed inventory.

Implement approved exact rules in `public/.htaccess` at its marked location,
before app routes. Escape regex characters and use fixed local destinations,
not untrusted request input. Test one-hop redirects, final 200 status,
canonical URL, preserved/removed query strings and absence of loops. Rebuild
and rerun artifact and real Apache routing tests after editing. No automated
CSV-to-configuration generator is provided.

## Before any future cutover

- Back up the entire existing WordPress filesystem, database, DNS and server
  configuration privately. Prepare a documented restore path and rollback
  decision before replacement. Preserve email MX/SPF/DKIM/DMARC records.
- Upload only the **contents of the generated dist directory**, including its
  hidden `.htaccess`. Install the private PHP backend/config/vendor/runtime
  separately, outside the document root as described in the main README.
- Use a clean document root. Remove old WordPress files from the live root
  only during the approved migration, after a recoverable private backup;
  never leave old PHP, plugins, uploads, credentials or backup archives mixed
  into the new artifact. The new PHP guard is defense in depth, not a cleanup
  procedure. Preserve verified legacy media URLs deliberately if required.
- Validate DNS, apex/www certificate coverage, HTTPS detection, private file
  denial, PHP handler, SMTP configuration and the entire checklist below on
  the actual host. Clear old WordPress/Hostinger/CDN caches and stale rewrite
  rules. Do not ship staging noindex or authentication to production.
- Check the final robots/sitemap/canonicals and submit the new sitemap through
  the owner's Search Console after approval. Monitor old URLs, 404 reports,
  email/form delivery and redirect chains. Keep the approved redirects and
  rollback materials for the migration's agreed retention period.

## Required target-server acceptance checks

Use the canonical domain once deployed with explicit approval; no new application target-server
checks have been performed in this phase. The authorized live legacy crawl
is read-only and does not validate the replacement server configuration.

- HTTP and www redirect once to HTTPS apex with path/query intact; no proxy
  HTTPS loop. `/index.html`, `/catalog/` and `/catalog/index.html` canonicalize.
- `/` and a directly opened/refreshed `/catalog` return 200 with distinct title,
  description, canonical, Open Graph, Twitter, JSON-LD and static readable HTML.
- Unknown URLs and missing assets return **404**, with the custom noindex error
  document. `/404.html` itself returns 404. There is no blanket SPA fallback.
- `/api/quote.php` executes PHP, rejects GET with JSON/405, and never returns
  application HTML or PHP source. Unknown API paths do not become app pages.
  Recheck method/origin/body limits and mocked-delivery protections before any
  separately approved live-mail check.
- Dotfiles, `.vite/manifest.json`, private backend paths, source maps and backup
  files are inaccessible. No old WordPress executable files remain in the root.
- JS/MJS/CSS, WebP, WOFF2 and PDF MIME types are correct, CSP permits theme,
  animations, quote submission, PDF worker/blob pages and full-screen controls,
  and response headers are present on errors as well as successes.
- HTML is revalidated; fingerprinted assets are immutable; public PDFs/fonts
  revalidate after their shorter TTL. PDF `Range: bytes=0-99` returns 206 with
  Content-Range and 100 bytes, without gzip/Brotli. HTML compression works.
- Browser checks at desktop/mobile sizes cover typography, theme persistence,
  transitions, catalog flipping/zoom/fullscreen and quote feedback. Measure
  layout shift around the static-snapshot-to-client transition before release.


## Files changed in the Phase 5 follow-up

Modified: `public/.htaccess`, `scripts/prerender.mjs`, `vite.config.ts`,
`package.json`, `eslint.config.js`, `src/useInitialHashScroll.ts`,
`migration/redirect-map.csv`, `README.md`, `migration/README.md`,
`tests/apache-routing.test.mjs`, `tests/seo-routing.test.mjs`.

Created: `src/legacyFragments.ts`, `tests/apache-http-client.php`,
`tests/catalog-dev.test.mjs`, `tests/legacy-migration.test.mjs`,
`migration/legacy-inventory.json`, `migration/apache-http-results.json`.
No source files were removed. Generated/ignored test data is in `.tools`;
production output is in ignored `dist`.

## Completion verdict

The authorized local Phase 5 implementation, public discovery and real Apache
HTTP validation are complete. All 90 JavaScript/HTTP tests, 126 mocked PHP checks,
ten PHP syntax checks and lint passed; repeated clean builds matched all 81
file hashes. No tests were skipped or counted as passed without execution.
The public inventory is partial by its nature, with the exact missing exports
specified above. Production Hostinger/LiteSpeed and visual browser verification
remain release requirements, not locally proven facts. Phase 6 has not started.
No deployment, push, live-site modification, credentials or email occurred.
