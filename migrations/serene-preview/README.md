# Serene backend migration preview

Run `node test.mjs` with Node 24. This uses disposable SQLite, an in-memory D1 adapter and fake identities. No network or third-party packages are required. Never use the test identity implementation in a Worker.

This branch adds no live resources. The Worker has no routes, credentials, timers or bindings. Only GET /health responds without configuration. A readiness response from that route does not indicate a connected database.

## Integration contract

All business calls require a Bearer token. IDENTITY is a future private service binding. Its /verify endpoint must validate signature, issuer, audience, expiry and account status for the intended Firebase project and return a stable uid plus a server-controlled tenderEditor flag. DB is a proposed isolated D1 binding using schema.sql. Use synthetic data only. JSON POSTs require Content-Length up to 32 KiB. See test.mjs for request examples.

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

## Separate approval required

First test in a local Workers runtime with local D1 and synthetic identity, including concurrent retries, CPU, body limits and rollback. Confirm unused free D1 and Workers allowances and provider costs. Proposed later staging resources are one new Worker serene-backend-preview and one empty database serene-preview-db. No existing Workers, websites, Firebase rules, DNS, routes or subdomains should be replaced. No production IAM, billing, secrets or cron changes are part of this branch. Only connect a verified identity service in a separately reviewed change. Keep rollout blocked until these checks pass. Discarding this branch requires no production rollback.
