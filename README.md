# PassBlinds: private PHP quote backend (Phases 2–3)

The React/TypeScript/Vite design is unchanged. The quote form now posts JSON to
`/api/quote.php`. PHP sends an HTML + plain-text email through authenticated SMTP
using PHPMailer. Sender, envelope sender and recipient are `info@passblinds.com`;
the validated customer email is Reply-To. There is no database, WordPress,
Vercel or Resend runtime dependency.

## Required platform capabilities — verify before migration

These are requirements, not claims about the current Hostinger account:

- PHP **8.2 or newer** with JSON, mbstring, OpenSSL, ctype, filter and hash.
- PHP must execute `.php` files rather than serve their source as static text.
- A valid CA trust store, outbound authenticated SMTP and the correct mailbox
  hostname, port and encryption from the actual Hostinger mailbox settings.
- `info@passblinds.com` must exist and be authorized as the sender. Verify the
  domain's SPF, DKIM and DMARC configuration without removing existing records
  blindly. SMTP acceptance does not guarantee inbox delivery.
- An absolute directory outside **all** public document roots and URL aliases,
  readable by PHP, with a writable private runtime subdirectory. Filesystem
  `flock`, truncation and flush must work correctly on that storage. Confirm
  `open_basedir` allows access to this directory.
- A supported way to expose `PASSBLINDS_PRIVATE_DIR` to `getenv()` in the actual
  web PHP process. `.env.example` is documentation only; PHP/Vite do not load
  this variable automatically. No Apache/Hostinger environment mechanism is
  assumed or configured in this phase.
- Composer 2 locally or in a trusted build environment. Composer need not run
  on hosting if its installed private vendor directory is transferred with
  the backend. Node **22.13+** is recommended for the frontend dependency set;
  Node 22.22+ supports the included TypeScript test command. Node is not a
  production PHP runtime requirement.

## Public/private layout

Deploy only the **contents** of `dist/` into the public document root in a later,
authorized phase. Vite copies `public/api/quote.php` to `dist/api/quote.php`.
The private directory is transferred separately, outside the document root:

```text
private-parent/
  public_html/                   # public document root
    index.html
    assets/...
    api/quote.php                 # public bootstrap only
  passblinds-server/             # PASSBLINDS_PRIVATE_DIR points here
    composer.json
    composer.lock
    vendor/                      # installed by Composer; never public
    src/QuoteService.php
    src/RateLimiter.php
    src/SmtpMailer.php
    src/PrivateFiles.php
    src/DeliveryGuard.php
    mail-config.php              # private, ignored by Git
    runtime/                     # private, ignored by Git
      rate-limit.json
      delivery-limit.json
      quote.log
```

The `server/` source directory corresponds to `passblinds-server/` above. Do not
upload the repository root, `server/`, `.env*`, `tests/`, `.tools/` or
`node_modules/` into `public_html`. Serving the repository root as the document
root violates this layout. A `public_html` directory protected only by hidden
filenames is not private storage. The endpoint refuses a private directory,
configuration file, vendor entry point or runtime path resolving inside the
public root. It also checks for runtime-file symlinks.

## Prepare private configuration (not performed automatically)

1. Install the locked PHP dependency outside the public directory:
   `composer install --working-dir=server --no-dev --prefer-dist --optimize-autoloader`.
2. Copy `server/mail-config.example.php` to **private** `server/mail-config.php`.
   Fill in verified SMTP hostname, port, encryption (`smtps` or `starttls`),
   mailbox username and password there. Use port 465/SMTPS or 587/STARTTLS only
   if confirmed by the mailbox provider; no actual host settings were verified.
3. Set `allowed_origins` to exact production origins (scheme + host + optional
   port, no path or trailing slash). No cross-origin CORS access is enabled.
   Requests without Origin remain subject to all validation and rate limits.
   Cross-site Fetch Metadata is rejected even when Origin is absent; opaque
   `null` origins and preflight OPTIONS are rejected. No credentialed CORS or
   wildcard origin is enabled.
4. Generate `rate_limit_secret` with
   `php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'` and store it privately.
5. Create or allow PHP to create `runtime/`. Owner-only permissions are enforced: private backend and runtime directories
   `0700`; config/runtime files `0600`. Source and autoload files must be regular
   files and must not be writable by group/others. Hard-linked secret/runtime
   files and runtime symlinks are rejected at the point of use. The PHP
   user must read config/source/vendor and write runtime. Existing permissions
   must be checked explicitly; the endpoint sets a restrictive umask for
   newly created files. Do not grant public or group write access.
6. Configure `PASSBLINDS_PRIVATE_DIR` to the absolute private directory in the
   hosting's supported PHP environment. Test visibility without printing secrets.
7. Keep PHP display_errors disabled; configure native PHP error logs outside
   public directories. Application logs contain fixed categories and UTC times,
   never SMTP exception text, credentials, IPs or customer form data.

There are deliberately no real credentials or active `mail-config.php` in Git.
Without valid private configuration the endpoint returns JSON HTTP 503 and does
not send mail. `.tools/` is an ignored, workspace-local Composer download/cache,
not a production dependency or deployment artifact.

## Validation and delivery behavior

- JSON POST only; maximum **16 KiB** request body, read with a hard byte limit.
- Full name: 2–120 Unicode characters. Phone: 7–24 characters, at least seven
  digits, with digits, spaces, `+`, `(`, `)` and `-` allowed. Email: conservative
  ASCII mailbox format, local part ≤64 and total ≤254 characters. US ZIP or
  ZIP+4. Treatment must match the existing allowlist or be empty. Details are
  optional and limited to 2,000 Unicode characters. Unexpected field types,
  invalid UTF-8 and inappropriate control characters are rejected.
- Client/server validation uses the same fixtures. Text is trimmed, CRLF/CR
  normalized, HTML safely escaped; email has both HTML and plain-text bodies.
- The actual hidden `website` honeypot is submitted and checked. A minimum
  900 ms form age is supplementary protection, not proof of a human visitor.
- Five POST attempts per peer address per 60 seconds. The limiter stores HMAC
  keys, not raw IPs, in one locked file. Expired entries are removed on access;
  maximum 1,000 active entries and a 256 KiB read limit. Capacity exhaustion,
  malformed/unwritable storage or inability to acquire a lock within 250 ms
  fails closed. Storage is not an email queue and contains no quote payloads.
- SMTP attempts are additionally capped globally at 20 per minute by default
  (`max_deliveries_per_minute`, integer 1–100). A separate ≤1 KiB state file is
  locked throughout delivery, allowing only one SMTP transaction at a time.
  Busy/quota requests receive 429 without waiting on SMTP. Failed attempts count
  against the quota. These limits intentionally trade availability under abuse
  for bounded outbound work; choose a cap below the verified mailbox quota.
- Only `REMOTE_ADDR` is trusted. Forwarded-IP headers are ignored. If hosting
  puts every visitor behind a shared proxy address, limits will be shared;
  verify actual behavior before launch. Do not enable header trust without
  defining and verifying trusted proxies.
- SMTP requires authentication and TLS with certificate verification. Connect/
  socket timeout: eight seconds; SMTP response time limit: fifteen seconds
  (PHPMailer may extend DATA response waiting). These are per-operation limits,
  not a guaranteed wall-clock deadline for the entire SMTP transaction.
- Browser timeout: 30 seconds; active requests are locked against duplicate
  submissions and cancelled on component unmount. No automatic retries occur.
  A timeout/disconnect can leave delivery uncertain even if SMTP eventually
  accepts the message; the user is told to contact the team before resubmitting.
- Browser submissions use same-origin mode and reject redirects so a 307/308
  cannot forward customer form data to another endpoint. Only fixed client
  messages are displayed for server/network failures; arbitrary exception text
  is not echoed to the page.
- A success screen requires an HTTP success response with JSON `ok === true`.
  HTML fallbacks, malformed JSON and missing/false `ok` cannot produce success.
- Application logging is bounded to approximately 1 MiB in one private file,
  reset under lock when full. Protect runtime/config backups too.

## Local checks (no real emails)

```sh
npm ci
composer install --working-dir=server --no-dev --prefer-dist
npm run test:quote
npm run test:security
npm run lint
npm run build
npm run test:security:build
composer validate --working-dir=server --strict
composer check-platform-reqs --working-dir=server --no-dev
npm audit
composer audit --working-dir=server --locked
```

PHP tests use injected delivery callbacks and a PHPMailer transport mock that
constructs MIME without connecting to SMTP. Tests cover validation parity,
escaping, honeypot, rate limits/expiry/storage bounds/locking, failure handling,
SMTP options, concurrency, file permissions, late symlinks/hard links, global
SMTP quotas and private-directory rejection. Temporary test storage is created
and removed only under `tests/.runtime/`. The endpoint harness additionally
needs CLI `proc_open`; this is a test-only requirement, not a production one.
Frontend tests mock `fetch`, including success-contract checks, cancellation,
timeouts and duplicate submissions.

`npm run dev` remains the Vite frontend server. Vite does **not** execute PHP.
A PHP-capable local server with the proper private-directory environment is
needed for a real endpoint smoke test. Never test SMTP delivery without
separate explicit authorization.

No routing, Apache rewrites, SEO, assets, deployment automation or live hosting
configuration is changed in Phases 2–3. Those remain later migration work. In
particular `/catalog` routing must still be addressed before a Hostinger cutover.

## Security boundary and production verification

Vite's development file policy explicitly denies `server/`, `.tools/`, tests,
Git metadata, environment files, certificates and logs. Keep development servers
on loopback; a Vite server is not production hosting. Production source maps are
explicitly disabled. Regression checks use Vite's resolved file-serving policy
and inspect the build output for private paths, source maps and test canaries.
They do not prove the absence of every possible secret in arbitrary future code.

Private file opens validate permissions, type, link count and inode before any
read/write, and exclusive creation handles competing workers. Standard PHP does
not provide a portable `O_NOFOLLOW` open here: these checks depend on owner-only
directories, trusted parent directories and PHP-user isolation. Another site
running under the same OS identity is outside this application's isolation
boundary. Do not place private files in a directory writable by unrelated sites.

Before any live cutover, separately verify:

- PHP 8.2+ and all required extensions/functions; effective PHP user ownership,
  `getenv`, `realpath`/`lstat`/`fstat`, `fopen`, `flock`, `umask`, and filesystem
  write/flush/truncation behavior. Runtime is not suitable for independent web
  nodes without shared, reliable locking. CLI `proc_open` is only a test need.
- `open_basedir` permits the private backend and runtime while no other virtual
  host, alias, symlink, backup URL, directory listing or misconfigured document
  root exposes them. Endpoint checks know only the current document roots; they
  cannot inspect Hostinger's complete virtual-host configuration.
- HTTPS, certificate validity, supported TLS and outbound SMTP authentication,
  correct CA trust, sender authorization and email DNS records. Only a later,
  explicitly authorized delivery test can establish real SMTP behavior.
- Web-server body/read time limits, connection limits and maximum PHP worker
  usage. The 16 KiB application read cap cannot prevent the web server/PHP from
  buffering a larger upload or holding a slow connection before this code runs.
- Correct visitor peer IP handling behind any proxy; do not blindly trust
  forwarded headers. A shared proxy may make all visitors share one IP limit.
- Public URLs must not serve private config, vendor/source/runtime files,
  `.env*`, backup files or source maps. Deploy only the intended build contents.
  Native PHP errors and web-server logs must be private and must not log bodies
  or authorization data. Keep display_errors off in production PHP settings too.

If rate/delivery state becomes corrupt or storage/locking fails, delivery fails
closed. Repair private state during an operator-controlled maintenance window;
do not automatically delete it on errors or on every deployment. Logging can
fail silently when private storage is unavailable, so verify monitoring at the
hosting level. Rate limits and the honeypot reduce abuse; they do not prove
human intent or guarantee availability against a distributed denial of service.
Timeouts still cannot guarantee exactly-once email delivery, and no quote queue
or persistent customer data store is introduced.

Local validation uses mocked mail delivery. Production security, PHP pool
isolation, Hostinger compatibility and inbox delivery have not been verified.

## Phase 4: assets and performance

The layout, animation geometry, colors, content and quote backend are retained.
No SEO or Apache/server-routing changes are included.

Measured production files (uncompressed bytes; gzip figures use the same local
compression settings before and after, not measured network transfers):

| Item | Before | After | Change |
| --- | ---: | ---: | ---: |
| Whole deployment artifact | 55,486,230 | 30,608,535 | −44.84% |
| All deployment images, including variants | 38,098,593 | 13,118,550 | −65.57% |
| Homepage entry JavaScript | 303,234 | 249,508 | −17.72% |
| Homepage entry JavaScript, gzip | 91,983 | 78,149 | −15.04% |
| Total JavaScript, including PDF parser/worker | 2,005,191 | 2,011,235 | +0.30% |

Code splitting reduces the initial homepage payload; it does not eliminate the
catalog's dependencies. The small total-JavaScript increase includes the bounded
cache and loading logic. The catalog component, its CSS, PageFlip, PDF parser and
worker load through the catalog path, rather than entering the homepage's static
JavaScript graph. The existing `/catalog` selection and deep-link behavior remain.

- Removed 12 unreferenced images and replaced 18 original rasters with WebP.
  The reference audit checked TypeScript imports, dynamic URL templates, CSS
  URLs, theme swaps and absence of glob imports. There were no exact duplicate
  generated files in the measured baseline or final output. Exact removals and
  source hashes are in `scripts/removed-assets.json`.
- Checked-in WebP variants preserve native dimensions and aspect ratios. Opaque
  photos use quality 92/sharp YUV. Transparent pictures/logos use exact lossless
  encoding; five full-resolution decoded pixel comparisons passed locally.
  Recorded photo SSIM scores exceed 0.975. Diagram JPEG originals are retained
  because full-size lossless WebP was larger; their smaller variants are WebP.
- `src/imageAssets.ts` supplies static, bundler-resolved responsive URLs.
  Below-fold images are lazy/async with sizes/srcSet; the hero keeps full native
  cover resolution and high-priority preloading. The animated night overlay
  retains its original 1710 × 920 geometry. No cropping or layout is redesigned.
- Manrope is self-hosted from the exact Google Fonts v23 WOFF2 URLs used by the
  previous stylesheet: six unique subsets, 74,288 bytes total. Existing face
  declarations, Unicode ranges, weights 400/500/600/700 and font-display swap
  are preserved. Source URLs/hashes are in `scripts/font-manifest.json`; the
  SIL Open Font License is retained in `public/fonts/OFL-Manrope.txt`.
- The PDF is unchanged: 15,274,090 bytes, 65 pages. Local PDF.js inspection found
  text items on only four pages; the catalog is mostly raster content. No safe
  lossless PDF rewrite tool was available locally, so it was not recompressed
  or downsampled. A SHA-256 regression protects the exact original file.
- Catalog rendering prioritizes the visible page/spread, then nearby pages,
  retains at most ten cache entries and runs at most two render jobs. Eviction
  cancels obsolete work, removes image sources and revokes blob URLs; page/canvas
  resources are cleaned up. Unit tests cover visiting all 65 pages and revisits.
  These bounds are not measurements of browser heap or PDF.js's internal caches.

`npm run build` explicitly empties `dist/` and emits a Vite manifest. A stale-file
probe was removed and all 76 output-file hashes matched across repeated builds.
Only checked-in optimized assets and locked npm dependencies are needed for a
normal build. The optional `scripts/optimize-images.py` is an audit/reproduction
recipe requiring cwebp 1.6.0 and restoration of the verified original inputs;
it is not part of the production build and is not required on Hostinger.

Run `npm run test:performance` **after** building, in addition to the Phase 2/3
quote and security tests. It checks lazy chunk boundaries, responsive image
files/dimensions/aspect ratios, source references, eager hero/lazy content,
font integrity/license and PDF integrity. `test:security:build` additionally
rejects duplicate output files and private backend/config/vendor/runtime files.

Detailed measured results are in `scripts/performance-report.json`; exact
created/modified/removed paths are in `scripts/phase4-files.json`.

Browser access was unavailable and native computer-use permissions were not
granted in this session. No desktop/mobile screenshot comparison, interactive
catalog/animation check, browser memory profile or Lighthouse/Web Vitals run
was possible. Responsive asset checks and cache tests passed, but they do not
replace those browser checks before release. Local byte reductions are measured;
LCP, CLS, FCP, TBT and user-perceived speed improvements are not claimed. A later
hosting check must also confirm WOFF2/WebP MIME types, compression/caching and PDF
range requests; none of those hosting capabilities were verified here.

## Phase 5: SEO, static HTML and Apache routing

The production origin is `https://passblinds.com`. `scripts/seo.mjs` centralizes
route-specific title/description, canonical, Open Graph, Twitter Card and JSON-LD
for `/` and `/catalog`. Organization contact/social data and service descriptions
come from the existing project. No street address, service area, business hours,
reviews or ratings are invented. Organization plus Service is used instead of
fabricating a LocalBusiness address. The social preview uses the existing logo;
platform-specific WebP preview support still needs checking.

`npm run build` first empties/builds `dist`, then `scripts/prerender.mjs` renders
the actual React home/catalog components into separate static HTML documents.
There is no production Node.js dependency and no request-time SSR. Node and
locked npm dependencies are required only on the build machine. Build-time Vite
uses a separate `.tools/vite-prerender` cache so it cannot invalidate an open
development catalog. PageFlip/PDF.js are explicitly prebundled for lazy navigation. Browser globals
are guarded during rendering; PageFlip's existing ESM build is selected only
for the build-time renderer. PDF pages themselves are not prerendered: the
catalog introduction and direct PDF link are present without JavaScript.

The existing client uses createRoot to replace the static snapshot and retain
its established theme initialization, responsive state and animation behavior;
this is not hydration. Visual/content components were not redesigned.
The static quote form has an explicit same-origin POST action as a safety
fallback; without JavaScript it is hidden with a contact-email notice, so
customer details cannot default to a GET query. The PHP endpoint still requires
JSON and never treats an unsupported native form POST as delivered. A brief
snapshot replacement or layout shift is possible, particularly with saved dark
theme and mobile catalog state; browser regression/CLS measurements remain
required. `vite preview` is a static preview, not verification of `.htaccess` or
real HTTP error codes. Source `public/.htaccess` is a template: deploy the built
`dist/.htaccess`, whose exact inline-theme/JSON-LD CSP hashes are regenerated
for each build. Do not copy a previous build's header file onto new HTML.

`public/robots.txt` and `public/sitemap.xml` list only the two actual indexable
routes. Error pages are noindex. Only two verified historical path redirects are enabled;
[migration/README.md](migration/README.md) describes inventory, mapping, backup,
rollback, cutover and production acceptance requirements. The reviewed `migration/redirect-map.csv` is intentionally not consumed by the
application. `migration/legacy-inventory.json` records the authorized public
crawl; verified section fragments are handled in the existing client hash hook.

### Server requirements and verification limits

The generated `.htaccess` requires Apache 2.4-compatible rewrite directives,
including END, AllowNoSlash, DirectorySlash Off, ErrorDocument, DirectoryIndex
and permission to set Options
(-Indexes/-MultiViews). Hostinger's actual LiteSpeed behavior and AllowOverride
policy must be verified; these capabilities are not assumed. Modules/features
for headers, MIME types, setenvif, filters and Brotli or deflate are conditional:
confirm they actually run, rather than treating an ignored block as protection.
Use a working PHP handler for the exact quote endpoint and all previously
documented private-backend PHP/extension/open_basedir requirements.

Canonical redirects use a fixed authority and the server's real HTTPS state,
not client-supplied forwarded headers. A trusted TLS proxy must arrange reliable
server-level HTTPS detection; otherwise the HTTPS redirect can loop. Do not
solve that by blindly trusting X-Forwarded-Proto. HSTS is deliberately not
activated until certificate coverage/HTTPS and rollback implications are
verified. Do not enable includeSubDomains or preload without a separate review.

The rules route only `/` and `/catalog`; static files are preserved, API/PHP
requests are isolated, unknown URLs produce 404 using the generated noindex
error document. Dotfiles/private paths/backup files are denied as a secondary
safeguard. They do not replace keeping secrets outside the document root or
removing the old WordPress application during the approved cutover.

CSP uses exact script hashes plus same-origin scripts; it permits inline styles
needed by existing React/PageFlip behavior, same-origin/blob workers and PDF
frames/images. It does not enable cross-origin API access. Header policies
include nosniff, frame denial, referrer and permissions restrictions. HTML must
revalidate, hashed assets cache for one year, other public assets for one day,
and robots/sitemap for one hour. PDFs are excluded from compression to preserve
native byte-range behavior. No PHP file or private runtime is cached publicly.

Run all earlier tests after a clean build, plus `npm run test:seo`,
`npm run test:legacy` and `npm run test:routing`. The routing harness uses a
locally cached Apache/PHP Docker tooling image with networking disabled, no
WordPress startup, only this project's document root and isolated private test
fixtures. It executes PHP method/validation checks, static routing, security
headers, caching, gzip, PDF ranges and one-hop legacy redirects. See
[migration/README.md](migration/README.md) for the exact environment and limits.
A Docker engine and the documented cached image must already be available; the
tests never pull an image. All generated test files stay in ignored `.tools`.

For the development-catalog regression, start `npm run dev -- --host 127.0.0.1
--port 5173 --strictPort`, then run `npm run test:catalog:dev`. Its second test
runs a full production build with the dev server open and checks that the original
catalog dependency URL remains 200 and dependency-cache metadata is unchanged.

Native macOS Apache access remained denied even after an elevated retry. The
Docker fallback completed eight real HTTP tests successfully without changing
macOS security settings. Actual statuses are saved in
`migration/apache-http-results.json`; this verifies local Apache/PHP behavior,
not Hostinger/LiteSpeed or production compatibility. Browser controls remained
unavailable, so final visual, responsive and CSP/worker checks still need a real
browser. No deployment, push, credentials or real email were used.

## Phase 6: final validation and deployment packaging

Run `npm run package:deployment` for a clean frontend build plus deterministic
public/private packages. It creates `deployment/public_html`,
`deployment/private_backend`, two flat-root ZIPs, per-file/archive SHA-256 checksums,
and installation/rollback guides. Deployment outputs are ignored by Git and denied
by the Vite development server. Never configure a live backend in the generated
package directory; the packager refuses to overwrite an active config/runtime.

Composer installs the locked production dependency from the local cache with
scripts/plugins/network disabled. The private ZIP retains application PHP,
production autoload files, PHPMailer SMTP runtime source and license notices;
optional OAuth web utilities/translations/docs are not shipped. The public ZIP
excludes Vite's internal build manifest and all private/source/test/development
files. `npm run test:deployment` checks ZIP paths, hidden .htaccess, file modes,
CRC/content/checksums, production-only dependencies, blank example config and
relocated archive autoloading. No production config or runtime is generated.

For browser validation install Playwright 1.65.2 into ignored `.tools/browser-tools`
(using the official npm registry; no application dependency change), then run
`npm run test:browser` with an installed Chrome and the existing cached Docker
Apache/PHP tooling image. Chrome's sandbox stays enabled, a fresh local profile
is used, external page requests are blocked, and quote delivery is mocked. The
browser uses a loopback bridge to the actual isolated Apache/PHP fixture, including
its security headers, rather than a Vite-only approximation. The fixture has no
external network. Screenshots/results are outside both deployment ZIPs.

Set `PASSBLINDS_PUBLIC_ROOT=deployment/public_html` and
`PASSBLINDS_PRIVATE_SOURCE=deployment/private_backend` when testing the exact
packaged tree. The fixture copies only source/vendor into a fresh private test
location and supplies dummy config; it never creates real package credentials.
All PHP tests can also run under the cached PHP 8.3 CLI against an ephemeral Linux
filesystem. A macOS shared-folder nested-flock probe failed, so that mount is not
claimed to reproduce Linux lock behavior; the full native-Linux and native-macOS
mocked suites are recorded separately. Actual hosting runtime locking, ownership
and permissions still require an owner-controlled check before cutover.

Final validation found catalog defects in mobile portrait selection and very-short
reduced-motion animation timing. Mobile minimum width now tracks the single-page
viewport instead of allowing an accidental two-page spread. Reduced-motion arrow, keyboard, swipe and tap navigation uses PageFlip's
instant-turn API through the existing viewer capture handlers; normal animations retain
850ms timing. Browser regressions cover normal and reduced-motion controls and touch gestures. The flipbook also observes its inserted wrapper so a zero-sized first library measurement is corrected after layout, including under reduced motion. All-page browser checks require visible, nonzero-sized PDF images.

Read `deployment/INSTALLATION.md` and `deployment/ROLLBACK.md` before any future
owner-approved staging/cutover. Hostinger access, real SMTP delivery, production
HTTPS/CDN/rewrites and a complete historical URL inventory are not verified by
local packaging. No deployment, push, live-site changes or real email is performed
by these commands. Keep the existing website and recoverable backups until the
owner approves a verified cutover.

The final responsive checks also identified the existing oversized Why illustration
extending document width at 1280px and 768px. Horizontal overflow is now clipped
locally on that section; its layout and vertical reveal animation are preserved.
