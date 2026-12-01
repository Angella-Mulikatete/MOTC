# MOTC Uganda

Bitcoin, the mobile-money way. MOTC is an OTC desk where people in Uganda **buy** sats with MTN or Airtel mobile money and receive them over Lightning, or **sell** sats over Lightning and receive Uganda shillings on their phone. Staff monitor orders and resolve exceptions in an ops console at `/admin`.

Built with Next.js 16, React 19, TypeScript, PostgreSQL (Drizzle), Redis (BullMQ) and Bun.

## Documentation

Start at [`docs/`](docs/README.md):

- [Software Requirements Specification](docs/srs.md)
- [System overview](docs/architecture/overview.md) · [Backend](docs/architecture/backend.md) · [Frontend](docs/architecture/frontend.md)
- [Payment flows](docs/payment-flows.md) · [Database](docs/database.md) · [Code walkthrough](docs/code-walkthrough.md)

## Getting started

Requirements: [Bun](https://bun.sh) 1.3+, [Docker](https://www.docker.com) (for Postgres and Redis).

```bash
bun install
cp .env.example .env.local        # then fill in the values you need (see below)
bun run services:up               # Postgres on localhost:5433, Redis on localhost:6380
bun run db:migrate                # create the tables
bun dev                           # web app on http://localhost:3000
bun run worker                    # in a second terminal: runs background jobs (needed when REDIS_URL is set)
```

**Quickest possible start:** leave `DATABASE_URL` and `REDIS_URL` unset. The app then runs on in-memory storage with in-process jobs, every provider is a mock, and a simulator moves orders through their statuses. Only `bun dev` is needed. The BTC/UGX rate is live market data (needs internet); set `RATE_PROVIDER=mock` for a fixed rate offline.

### Minimum `.env.local` for the full local setup

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgres://motc:motc@localhost:5433/motc` |
| `REDIS_URL` | `redis://localhost:6380` |
| `MSISDN_ENCRYPTION_KEY` | 32 random bytes, base64: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `ADMIN_SECRET` | same format; enables the ops console |

Payment providers default to mocks. To use real sandboxes (MTN MoMo, Airtel UAT, Blink staging, LND on Polar regtest), see the provider sections of [`.env.example`](.env.example) and [Backend architecture: providers](docs/architecture/backend.md#providers).

### Deploying to Railway (test environment)

The repo builds one Docker image ([`Dockerfile`](Dockerfile)) used by two Railway services. See [System overview: deployment](docs/architecture/overview.md#deployment).

1. In Railway, create a project from this GitHub repo, then add a **PostgreSQL** and a **Redis** database.
2. Create two services from the repo and set each one's **config file path** (Settings → Config-as-code): `web` → `/railway/web.json`, `worker` → `/railway/worker.json`. Give `web` a public domain (Settings → Networking).
3. Set the variables (shared variables are easiest). Generate **new** keys; don't reuse local ones:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `REDIS_URL` | `${{Redis.REDIS_URL}}` |
   | `MSISDN_ENCRYPTION_KEY`, `ADMIN_SECRET` | 32 random bytes, base64 (command above) |
   | `SITE_PASSWORD` | a strong password: the whole site asks for it |
   | `LIGHTNING_PROVIDER`, `LIGHTNING_NETWORK` | `blink`, `signet` |
   | `BLINK_API_URL`, `BLINK_API_KEY`, `BLINK_WALLET_ID` | Blink **staging** values |
   | `TREASURY_MIN_LIGHTNING_SATS` | low (e.g. `1000`) while the staging wallet is small |
   | `MTN_PROVIDER` + `MTN_*` | `live` + sandbox keys (`MTN_TARGET_ENVIRONMENT=sandbox`, `MTN_CURRENCY=EUR`) |
   | `MTN_CALLBACK_URL`, `MTN_CALLBACK_TOKEN` | `https://<web domain>/api/callbacks/mtn`, 24+ random characters |
   | `BLINK_WEBHOOK_SECRET` | from the Blink staging dashboard webhook for `https://<web domain>/api/callbacks/blink` |

4. Re-run `bun run mtn:sandbox` locally with `MTN_CALLBACK_URL` set to the web domain (MTN only calls back to the host registered on the API user), and put the new MTN keys in Railway.
5. Deploy. `web` runs migrations first and goes live once `/api/health` answers.
6. Create an ops account against the Railway database: use the Postgres service's **public** connection URL and the same `ADMIN_SECRET`, e.g. in PowerShell `$env:DATABASE_URL="<public url>"; $env:ADMIN_SECRET="<same as Railway>"; bun run admin:create`.

### Ops console

```bash
bun run admin:create      # prints a one-time password and a TOTP secret for your authenticator app
```
Then sign in at <http://localhost:3000/admin/login>.

## Scripts

| Command | Does |
|---|---|
| `bun dev` / `bun run build` / `bun start` | Next.js dev server, production build, production server |
| `bun run worker` | Background job worker |
| `bun run test:unit` | Unit tests (no services needed) |
| `bun run test:integration` | Integration tests against Postgres, Redis and LND (needs `.env.test.local`) |
| `bun run typecheck` / `bun run lint` | TypeScript and ESLint |
| `bun run services:up` / `services:down` | Start/stop Postgres and Redis in Docker |
| `bun run db:generate` / `db:migrate` / `db:studio` | Drizzle migrations and data browser |
| `bun run mtn:sandbox` | Create MTN MoMo sandbox API users and keys |
| `bun run polar:setup` | Fund Polar regtest Lightning nodes and open a channel |
| `bun run lnurl:dev` | Local Lightning address `bob@localhost:4040` paying Polar bob, for testing buys (needs `LNURL_ALLOW_HTTP=true`) |
| `bun run admin:create` | Create an ops console account |

## Contributing

Keep the docs current: any change to behaviour, routes, schema, environment variables or architecture updates the matching file in `docs/` in the same change. See [`CLAUDE.md`](CLAUDE.md) for the mapping.
