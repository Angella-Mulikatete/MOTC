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
