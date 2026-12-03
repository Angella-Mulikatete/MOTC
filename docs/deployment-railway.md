# Deploying MOTC on Railway (test environment)

How the password-protected test deployment on [Railway](https://railway.com) is set up, how to deploy a change, and every problem hit while setting it up, with its cause and fix. Last verified: 2026-12-03 (a sell order created a real Blink invoice).

Production hosting is not decided yet; this is a **test** environment. See the [SRS open questions](srs.md#appendix-b-open-questions).

## 1. What runs where

```mermaid
flowchart LR
    U[Browser] -->|HTTPS + site password| W
    subgraph Railway project
        W["MOTC-web<br/>next start (port 8080)<br/>pre-deploy: db:migrate"]
        K["MOTC-worker<br/>bun worker/index.ts"]
        P[(Postgres)]
        R[(Redis)]
    end
    W --> P
    W --> R
    K --> P
    K --> R
    W -->|create invoice| B[Blink API]
    K -->|pay, poll, balance| B
    K -->|collect, payout| M[MTN MoMo sandbox]
```

| Railway service | Built from | Runs | Public domain |
|---|---|---|---|
| `MOTC-web` | repo `main`, root [`Dockerfile`](../Dockerfile) | The website, ops console (`/admin`) and API. Puts jobs on the Redis queue. | yes, port **8080** |
| `MOTC-worker` | same repo, same Dockerfile | Takes jobs off the queue and moves money: payment checks, Lightning and MTN payouts, plus the treasury check, payout breaker and reconciliation on a schedule. | no |
| `Postgres` | Railway database | Orders, quotes, admins, settings. | only while creating admin accounts (TCP proxy) |
| `Redis` | Railway database | Job queue (BullMQ) and live order updates. | no |

**All four must be in the same Railway project.** Variable references like `${{Postgres.DATABASE_URL}}` only resolve within one project.

One Docker image serves both app services. What makes it a web server or a worker is the **start command** set on each service. The build has no secrets (`.dockerignore` excludes every `.env*` file); settings are read when the process starts.

## 2. Current configuration

| Area | Setting |
|---|---|
| Lightning | **Blink mainnet** (real sats) with a small wallet balance. Blink staging (signet) is the goal, but its dashboard login codes didn't arrive (see [open items](#9-open-items)). |
| MTN | Sandbox (EUR, test API keys). Every "payment" is approved and no real money moves. The sandbox payout account is exempt from float checks (`sandbox: true`). |
| Airtel | Mock. Test with **MTN numbers only**: the mock doesn't complete payments when real providers are on. |
| Access | Whole site behind `SITE_PASSWORD` (HTTP Basic auth). `/api/callbacks/*` and `/api/health` stay open. |

> **Money risk while MTN is the sandbox.** A buy order sends real sats while the MTN "payment" moves no money. The loss is capped by: the wallet balance (keep it small), `MAX_PAYOUT_SATS`, the buy limits in the ops console, and the site password. Real Lightning and real MTN should go live together.

## 3. Setting up from scratch

### 3.1 Project and databases
1. Railway → **New project → Deploy from GitHub repo** → this repo. This creates the first app service; rename it `MOTC-web`.
2. In the **same project**: **+ Add → Database → PostgreSQL**, then **+ Add → Database → Redis**.

### 3.2 `MOTC-web` settings
| Settings section | Field | Value |
|---|---|---|
| Source | Branch | `main` |
| Deploy | Custom Start Command | `node_modules/.bin/next start -H 0.0.0.0` |
| Deploy | Pre-deploy step | `bun run db:migrate` |
| Deploy | Healthcheck Path | `/api/health` |
| Deploy | Restart Policy | On Failure |
| Deploy | Serverless | off |
| Networking | Public domain | Generate Domain, target port **8080** |

The repo also has [`railway/web.json`](../railway/web.json) with the same settings as config-as-code. In this project the file was **not** picked up, so the fields above were set by hand. Set them by hand and check them after every change to the service.

### 3.3 `MOTC-worker` settings
Create it with **+ Add → GitHub Repo → this repo**, in the **same project**.

| Settings section | Field | Value |
|---|---|---|
| Source | Branch | `main` |
| Deploy | Custom Start Command | `bun worker/index.ts` |
| Deploy | Restart Policy | On Failure (the default; "Always" may not be on your plan, and isn't needed) |
| Networking | Public domain | none |

Without that start command the worker runs the Dockerfile's default and starts a **second copy of the website** (its logs show `▲ Next.js … Ready`).

### 3.4 Variables on `MOTC-web`
Generate fresh secrets; never reuse local ones. Random 32-byte keys:
```
bun -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `MSISDN_ENCRYPTION_KEY` | 32 random bytes, base64 (44 characters ending in `=`) |
| `ADMIN_SECRET` | 32 random bytes, base64. **Not** a TOTP secret. |
| `SITE_PASSWORD` | a strong password |
| `LIGHTNING_PROVIDER` | `blink` |
| `BLINK_API_KEY` | key with READ, RECEIVE and WRITE |
| `BLINK_WALLET_ID` | the **BTC** wallet ID (not the USD one) from the Blink dashboard home page |
| `TREASURY_MIN_LIGHTNING_SATS` | `1000` while the wallet is small (default 200,000) |
| `MTN_PROVIDER` | `live` |
| `MTN_COLLECTION_SUBSCRIPTION_KEY`, `MTN_COLLECTION_API_USER`, `MTN_COLLECTION_API_KEY` | from `bun run mtn:sandbox` |
| `MTN_DISBURSEMENT_SUBSCRIPTION_KEY`, `MTN_DISBURSEMENT_API_USER`, `MTN_DISBURSEMENT_API_KEY` | from `bun run mtn:sandbox` |

Plus, depending on the Lightning network:

| Blink mainnet (current) | Blink staging (signet) |
|---|---|
| `LIGHTNING_NETWORK=mainnet` | `LIGHTNING_NETWORK=signet` |
| `LIGHTNING_LIVE=true` | (not set) |
| `BLINK_API_URL=https://api.blink.sv/graphql` | `BLINK_API_URL=https://api.staging.blink.sv/graphql` (the default) |
| `MAX_PAYOUT_SATS=5000` (hard cap per Lightning payout; default 100,000) | optional |

Without `LIGHTNING_NETWORK` the app assumes **mainnet**, and without `LIGHTNING_LIVE=true` it then refuses to start. That is a deliberate safety check.

Not set yet, and optional because the worker polls for status: `MTN_CALLBACK_URL`, `MTN_CALLBACK_TOKEN`, `BLINK_WEBHOOK_SECRET`. See [open items](#9-open-items).

### 3.5 Variables on `MOTC-worker`
The worker needs **the same** database, Redis, secrets and provider settings as the web service, or the two disagree (for example web quoting with Blink while the worker pays with the mock). Reference them instead of copying: **Variables → Raw Editor**, paste, then adjust to the variables you set on the web service.

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
REDIS_URL=${{Redis.REDIS_URL}}
MSISDN_ENCRYPTION_KEY=${{MOTC-web.MSISDN_ENCRYPTION_KEY}}
ADMIN_SECRET=${{MOTC-web.ADMIN_SECRET}}
LIGHTNING_PROVIDER=${{MOTC-web.LIGHTNING_PROVIDER}}
LIGHTNING_NETWORK=${{MOTC-web.LIGHTNING_NETWORK}}
LIGHTNING_LIVE=${{MOTC-web.LIGHTNING_LIVE}}
BLINK_API_URL=${{MOTC-web.BLINK_API_URL}}
BLINK_API_KEY=${{MOTC-web.BLINK_API_KEY}}
BLINK_WALLET_ID=${{MOTC-web.BLINK_WALLET_ID}}
TREASURY_MIN_LIGHTNING_SATS=${{MOTC-web.TREASURY_MIN_LIGHTNING_SATS}}
MAX_PAYOUT_SATS=${{MOTC-web.MAX_PAYOUT_SATS}}
MTN_PROVIDER=${{MOTC-web.MTN_PROVIDER}}
MTN_COLLECTION_SUBSCRIPTION_KEY=${{MOTC-web.MTN_COLLECTION_SUBSCRIPTION_KEY}}
MTN_COLLECTION_API_USER=${{MOTC-web.MTN_COLLECTION_API_USER}}
MTN_COLLECTION_API_KEY=${{MOTC-web.MTN_COLLECTION_API_KEY}}
MTN_DISBURSEMENT_SUBSCRIPTION_KEY=${{MOTC-web.MTN_DISBURSEMENT_SUBSCRIPTION_KEY}}
MTN_DISBURSEMENT_API_USER=${{MOTC-web.MTN_DISBURSEMENT_API_USER}}
MTN_DISBURSEMENT_API_KEY=${{MOTC-web.MTN_DISBURSEMENT_API_KEY}}
```

- The name after `${{` must match the service name exactly, capitals included. Type `${{` to get Railway's autocomplete.
- Whenever you add a variable to `MOTC-web`, add the matching reference here.
- `SITE_PASSWORD` is only needed on `MOTC-web`.
- When the references resolve, the canvas draws lines from the worker to Postgres and Redis. No lines means they don't resolve.

### 3.6 First deploy: what healthy looks like
- **`MOTC-web` deploy logs:** `drizzle-kit migrate` → `migrations applied successfully!` → `▲ Next.js … Ready`. The `NOTICE … already exists, skipping` lines from the migration are normal.
- **Health:** `https://<web domain>/api/health` → `{"status":"ok","checks":{"postgres":"ok","redis":"ok"}}`. It needs no password.
- **`MOTC-worker` deploy logs:** `listening on queue "orders"` and `listening on queue "ops" (treasury-check, breaker-check, reconcile, reconcile-nightly)`, then a `treasury-check` line every minute.
- `treasury-check: lightning=<n> LOW` followed by `buy paused` means the wallet holds less than `TREASURY_MIN_LIGHTNING_SATS`. Buying resumes on its own within a minute of the balance rising above it.

## 4. Ops console accounts
Admin accounts live in the database, so each environment needs its own. Create one from your machine against the Railway database:

1. Postgres → **Settings → Networking → TCP Proxy** (enable public networking), then apply the change.
2. Postgres → **Connect → Public Network** → copy the connection URL. The host looks like `….proxy.rlwy.net:<port>`. The `postgres.railway.internal` URL only works inside Railway, and the Raw Editor shows `${{…}}` templates, not usable values.
3. Locally, in a gitignored file or straight in the shell:
   ```powershell
   $env:DATABASE_URL="<public connection URL>"; $env:ADMIN_SECRET="<exactly the ADMIN_SECRET on MOTC-web>"; bun run admin:create <email> "<name>" operator
   ```
4. Hand over the printed password and TOTP secret securely; they are shown once. Each person adds the TOTP secret to an authenticator app.
5. Delete any local file holding the URL, and turn the TCP proxy off again when you're done.

`ADMIN_SECRET` must match the web service exactly: it encrypts each admin's TOTP secret. Change it, and existing admin accounts can no longer sign in.

**Signing in** is two steps:
1. The browser's own pop-up: any username, the **`SITE_PASSWORD`**.
2. The MOTC Ops page: email, admin password, and the **6-digit code** from the authenticator app. Not the TOTP secret itself.

## 5. Deploying a change
Auto-deploy is **off** on this plan, so a push to `main` deploys nothing by itself.

1. Push to `main`.
2. In Railway, click the service, press **Ctrl+K** and run **Deploy Latest Commit**. Don't use **Redeploy** from a deployment's `⋯` menu: that rebuilds the *same* old commit.
3. Check the deployment's **Details → Deployed via GitHub** shows your commit message.

| You changed | Deploy |
|---|---|
| Pages, API routes, ops console, order creation (including invoice creation) | `MOTC-web` |
| `worker/`, `server/jobs`, `server/payments`, treasury, reconciliation, breaker | `MOTC-worker` |
| Shared code both use (providers, repositories, `core/`), migrations | both (web first, it runs the migrations) |
| A variable | the service(s) using it; Railway prompts to redeploy |

Migrations run only from `MOTC-web`, so keep them additive: for a moment the old worker may run against the new schema.

## 6. Testing on the deployment
- **Sell:** at least 5,000 UGX (about 2,000 sats at current rates). Pay the invoice from a wallet that is **not** the desk's Blink account (Blink won't let an account pay itself), e.g. Wallet of Satoshi or Phoenix. Expect Awaiting payment → Funded → Paying out → Completed. A sell also tops up the desk wallet.
- **Buy:** once the desk holds more than `TREASURY_MIN_LIGHTNING_SATS`, enter the phone wallet's Lightning address.
- **Ops:** watch both orders in `/admin`, pause and resume a side in Settings, and set limits.

Step by step with statuses: [Payment flows](payment-flows.md).

## 7. Problems we hit, and their fixes

### Railway setup

| Symptom | Cause | Fix |
|---|---|---|
| Worker can't connect; no lines to Postgres or Redis on the canvas | The worker was created in a **different Railway project** | Delete it; recreate it inside the project that has Postgres and Redis |
| Worker logs `▲ Next.js … Ready` | Config-as-code wasn't applied, so the Dockerfile default (the website) ran | Set Custom Start Command `bun worker/index.ts` |
| `ADMIN_SECRET: Must be 32 bytes, base64-encoded` | An admin's TOTP secret (32 base32 letters and digits) was pasted as `ADMIN_SECRET` | Generate 32 random bytes in base64; worker references `${{MOTC-web.ADMIN_SECRET}}` |
| `Invalid payment provider configuration: BLINK_API_KEY … MTN_… required` | Providers set to `blink`/`live` but the keys weren't passed to the worker | Add the references from [3.5](#35-variables-on-motc-worker) |
| `LIGHTNING_LIVE: Refusing to use mainnet Lightning without LIGHTNING_LIVE=true` | The worker referenced the mainnet settings but not `LIGHTNING_LIVE` (or `LIGHTNING_NETWORK` was missing, which defaults to mainnet) | Add `LIGHTNING_LIVE=${{MOTC-web.LIGHTNING_LIVE}}` (and `LIGHTNING_NETWORK`) |
| Railway "Not Found: the train has not arrived" page; `x-railway-fallback: true` | `MOTC-web` showed **Completed**: its start command was `bun run db:migrate`, which runs once and exits | Start command `next start …`; move `db:migrate` to the pre-deploy step |
| Pushed a fix but the site didn't change | Auto-deploy is off | **Deploy Latest Commit** (Ctrl+K) |
| `getaddrinfo ENOTFOUND` creating the admin account | Used `postgres.railway.internal` (private) or the Raw Editor templates | Use the **public** TCP-proxy URL (section 4) |
| Browser pop-up asks for a username and password | That's `SITE_PASSWORD`, not the admin login | Any username + `SITE_PASSWORD` |
| "Please match the requested format" on the authenticator code | The TOTP secret was typed instead of the 6-digit code | Use the code from the authenticator app |

### Bugs that only show up in the production build
None of these appear with `bun dev`, which renders everything per request and has your `.env.local`. They appear in Railway's Docker build, which prerenders pages and has **no environment variables at build time**.

| Symptom | Cause | Fix (commit) |
|---|---|---|
| Sign-in succeeds (the `motc_admin` cookie is set) but `/admin` sends you back to the login page; response headers `X-Nextjs-Cache: HIT`, `X-Nextjs-Prerender: 1` | `currentAdmin()` checked `ADMIN_SECRET` before reading the cookie. At build time there's no secret, so it returned "not signed in" without touching a request-time API, and Next.js cached the redirect to login as the page for a year | Read the request first (`509aa82`), then `await connection()` (`01ed1d7`) |
| Logs: `Route "/admin": Next.js encountered the unstable value Date.now() while prerendering` | A runtime prerender (used for link prefetching) has cookies, so it reached the session expiry check and its clock read | `await connection()` at the top of `currentAdmin()` (`01ed1d7`) |
| A 1,000-sat quote shows "Something went wrong" (500) instead of "The minimum trade is 5,000 UGX." | Pages and API routes are bundled separately, each with its own copy of `HttpError`, while services are shared through `singleton()`. `instanceof` fails across copies | `HttpError` carries a `Symbol.for` brand, checked by `isHttpError()` (`b5e3653`) |
| Every sell: "We couldn't reach our payment partner"; log: `[blink] lnInvoiceCreate: Invalid external id string passed` | Blink accepts only `/^[a-z0-9_-]{1,100}$/` (lowercase) as an invoice `externalId`; its error message doesn't say so. Local testing used LND, which ignores the field | Send the order ref lowercased (`252ee91`) |

Also added: clearer error messages (`db911a6`). Rule failures show their reason; payment provider failures show "We couldn't reach our payment partner just now…" (503); a lost connection and the host's own error pages get plain messages. The technical cause is always in `MOTC-web`'s log.

**Checking for this class of bug before deploying:** build without env vars, like Railway does, and read the route table:
```
# from a copy of the repo without .env.local
bun run build
```
Anything behind a login must show **◐** (partial) or **ƒ** (dynamic), never **○** (static). The message ``connection() rejects when the prerender is complete … /api/rates`` during the build is known and harmless: the build still succeeds.

## 8. Finding the cause of an error
1. **What the user sees:** with the clearer messages, the page usually says which kind of problem it is (a rule, the payment partner, the connection).
2. **Browser DevTools → Network:** click the red request. **Response** shows the message; **Payload** shows what was sent.
3. **Railway → service → Deploy Logs**, filtered by `Error`, `blink` or the order ref (`MOTC-…`). Errors from pages and the API are in `MOTC-web`; anything after the order is created (payments, payouts) is in `MOTC-worker`. If a failure isn't in the log, make sure you're looking at the deployment that served it: logs are per deployment.

## 9. Open items
- **Blink staging (signet):** the staging dashboard didn't send email login codes. To try: sign up through the Blink mobile app in staging mode (tap the logo 3 times before login) with a phone number, or ask Blink via dev.blink.sv → Contact. Then switch to the signet column in [3.4](#34-variables-on-motc-web).
- **Blink API key spending limit:** optional; currently unlimited. If the key leaks, the wallet balance is the only cap.
- **Callbacks:** `MTN_CALLBACK_URL`/`MTN_CALLBACK_TOKEN` (needs `bun run mtn:sandbox` re-run with the Railway domain) and the Blink webhook (`BLINK_WEBHOOK_SECRET`). Without them the worker polls, which is slower but works.
- **Config-as-code:** why `railway/*.json` wasn't applied is unknown; settings are entered by hand (sections 3.2–3.3).
- **Auto-deploy, CI, backups, monitoring:** not set up.
- **Postgres TCP proxy:** turn it off when no one is creating admin accounts.
