# Serene backend migration preview

Run npm install and npm test with Node 24. Tests use local SQLite, workerd, simulated D1 and synthetic signing keys. No production accounts or payments are needed.

The staging configuration targets only serene-preview-db. Its schema was installed in Cloudflare and verified by reading sqlite_master. Do not reapply schema.sql. Public hosting and preview URLs are disabled. Configuration alone does not prove a remote release.

## Integration contract

stage.mjs verifies Firebase RS256 ID tokens for serene-arch-studio with Google public keys, verified email and the boolean custom claim serenePreview=true. Use only synthetic staging accounts. No custom claims have been assigned. This check does not detect revoked sessions before token expiry. The tenderEditor claim gates imports. No browser-controlled UID is trusted. JSON POSTs accept up to 32 KiB. See test.mjs for route examples.

| Route | Preview behaviour | Before live use |
|---|---|---|
| POST /register | Creates one profile and one welcome record atomically | Map existing users/{uid}, prevent duplicate welcome hooks, separate marketing consent from account notices |
| GET /professionals | Approved name, qualification and identifier only | Moderate labels and replace internal IDs with opaque directory references |
| POST /briefs | Client selects optional approved professional. Serene receives a review record | Add staff access and explicitly approved assignment. Never publish contact details |
| POST and GET /tenders | Trusted editor imports up to 20 records with UTC epoch milliseconds. URL deduplication and expiry filtering | Map existing /scrape output and RTDB records, validate source domains and deadlines. No live scraping or cron here |
| POST /boq | Quantities times supplied integer UGX rates rounded per line | Validate rate sources and engineering quantities. Existing AI /boq-generate stays separate |
| POST /checkout | Active server-priced offer creates unpaid intent | Use existing Serene Pesapal merchant only. Require customer authorisation, verified transaction lookup, amount, currency and reference reconciliation before fulfillment |
| POST /renders | Stores pending job using a fixture key | Verify asset ownership and limits before resolving sourceURL for renderQueue. Rendering and processVideoJob remain external |
| GET /jobs | Latest 100 records for caller only | Add pagination and reviewed transitions |

Briefs, checkout and renders require Idempotency-Key unique per user and operation. Duplicate identical requests return the same job. Changed data with the same key returns 409. Pending records have no consumer. There is no payment, email delivery, provider invocation or production data sync.

## Release checks

Publish only the separate private staging Worker. Verify bindings, absence of public endpoints, real Firebase test identity, CPU limits and free quota headroom before considering integration. No production routing, backend writes, external dispatch or production credentials are required. Keep all existing Workers unchanged.

## Browser and provider checks

Run `CHROMIUM=/path/to/chromium npm run test:browser` with Node 24. The browser test serves the client module on a synthetic origin and dispatches requests directly to local workerd with disposable D1 and generated test keys. It exercises the client API, not the production marketplace UI. It does not deploy or call external providers.

- client.mjs expects a trusted Firebase token supplier and a same-origin /api/preview/ gateway stripping that prefix before forwarding to the private Worker. No public proxy or production routing is configured. Never use a ChatGPT login token as a Firebase ID token. A verified server-side account link or a separate approved staging login is required.
- sandbox.mjs is server-only. The status reader targets Pesapal sandbox only. It needs an authenticated sandbox token and an order tracking ID associated with the stored merchant reference. Test responses never mark an order paid. Never accept a callback as payment proof. Retain the existing Serene merchant for separately approved live integration.
- renderPayload needs a trusted, ownership-checked asset registry. Pass only server-issued URLs for approved assets. No render provider submission is performed.
- The deployed preview remains private. Welcome and review jobs stay pending. No email, payment or render processor is started by these modules.

## Private gateway and provider preflight — 26 December 2026

gateway.mjs is a staging-only handler for /api/preview/. Bind SERENE_PREVIEW to the existing serene-backend-preview Worker from a trusted Cloudflare caller. Do not point it at workers.dev. Only the explicit method/path allowlist passes through. The handler drops cookies and forwards the Firebase bearer token and optional idempotency key. The browser suite exercises the service binding using two workerd isolates. No remote gateway is installed.

For the hosted marketplace, first confirm whether the hosting runtime supports a Cloudflare service binding in this account. A different runtime needs a separately approved authenticated bridge. Do not trust a ChatGPT session token or match accounts by email alone. An isolated test login needs a verified Firebase email and the Boolean serenePreview claim. Do not assign that claim to customer accounts.

The existing GitHub Replicate credential passed read-only account and model checks in runs 51986299518 and 51986612334. The demo-only Pesapal token helper was checked using the Uganda sandbox fixture from https://developer.pesapal.com/start/test-data/. An unknown synthetic tracking ID did not reconcile. No live merchant keys, predictions, notifications or payment transactions were used. Public demo credentials are not included in source. Production settlement and dispatch are outside this test.

## Private single-Worker staging entry

entry.mjs now mounts the gateway under /api/preview/ in the private backend itself. It forwards to the same authentication and D1 code inside one isolate. The original /health and signed API routes remain compatible. No network hop or additional Worker is needed for this stage. The caller still needs a private connection and a verified, preview-authorised Firebase ID token. This does not publish the gateway on the marketplace. runtime-test.mjs checks the mounted path directly, while browser-test.mjs separately exercises a service-bound caller. The dashboard upload bundle in dist is generated with Wrangler dry-run, with source-map comments removed and the jose license included.
