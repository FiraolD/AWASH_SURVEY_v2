# Awash Insurance Motor Damage Survey

A bilingual (English and Amharic) web application for managing vehicle damage surveys, parts catalogues, report approvals, PDF generation, and audit history.

## Stack

- Next.js App Router and React
- TypeScript
- PostgreSQL with Drizzle ORM
- Auth.js
- Tailwind CSS

## Requirements

- Node.js 22.x
- PostgreSQL 15 or newer
- npm

## Local setup

1. Install dependencies and create a local environment file:

   ```powershell
   npm ci
   Copy-Item .env.example .env
   ```

2. Set `DATABASE_URL` and a unique, random `AUTH_SECRET` of at least 32 characters in `.env`. Configure `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_FULL_NAME`, and a unique `INITIAL_ADMIN_PASSWORD` of at least 16 characters for the initial administrator.

   Generate an authentication secret with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

3. Create the PostgreSQL database and apply migrations:

   ```powershell
   npm run db:migrate
   npm run db:seed
   ```

   The initial administrator is created with a required password change. The seed command does not create default credentials.
   Administrators set individual temporary passwords of at least 16 characters for new or reset accounts; those users must change them at next sign-in. Share temporary passwords through a secure channel.

4. Start the development server:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:3099`.

## Environment variables

See [.env.example](./.env.example) for the complete template.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Unique Auth.js signing/encryption secret; required in production |
| `AUTH_URL` | Public application URL used by Auth.js when required by the deployment |
| `APP_URL` | Public origin used to allow the trusted reverse-proxy host for Server Actions |
| `TRUST_PROXY_HEADERS` | Set to `true` only when a trusted proxy overwrites `X-Forwarded-For` |
| `ALLOW_SQL_CONSOLE` | Enables the privileged SQL console; leave disabled unless explicitly needed |
| `ALLOW_SQL_WRITES` | Allows SQL writes when SQL console is enabled; defaults to `false` |
| `SQL_CONSOLE_DATABASE_URL` | Optional restricted read-only PostgreSQL URL used when SQL console is enabled |
| `DEFAULT_LOCALE` | Default locale (`am`, `en`, or `om`) |
| `INITIAL_ADMIN_*` | Required once when seeding the initial administrator |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | PostgreSQL credentials for Docker Compose |

Never commit `.env`, production secrets, database dumps, or backup files. Use TLS in production, restrict database network access, and use strong unique passwords. When using Docker Compose, use URL-safe characters in `POSTGRES_PASSWORD` because it is embedded in `DATABASE_URL`.

## Docker Compose

Configure `.env` with the required PostgreSQL and Auth.js values, including the public `APP_URL`, then run:

```powershell
docker compose up --build -d
```

The application is bound on loopback (`127.0.0.1:3099`) so it sits behind an HTTPS reverse proxy. Docker builds use the repository's lowercase `dockerfile`; deployments must preserve that filename. Apply migrations and seed the initial administrator before starting the application:

```powershell
docker compose build
docker compose up -d db
docker compose run --rm --no-deps app node ./node_modules/tsx/dist/cli.mjs db/migrate.ts
docker compose run --rm --no-deps app node ./node_modules/tsx/dist/cli.mjs db/seed/seed.ts
docker compose up -d app
```

The container runs as a non-root user.

## Quality checks

```powershell
npm run typecheck
npm test
npm run lint
npm run build
```

`npm run preflight` runs the typecheck and production build. CI runs all four quality checks on Node.js 22.

## Backups and restore

Use `npm run db:backup` for a database backup. Store backups outside the application host when possible and test restores regularly. The administrative restore endpoint accepts JSON or multipart uploads up to 50 MiB; larger backups must be handled through a controlled database restore procedure.

## Production deployment checklist

- Set `NODE_ENV=production`, `DATABASE_URL`, a unique `AUTH_SECRET`, and the correct `APP_URL`.
- Run migrations before serving traffic; take and verify a backup before schema changes.
- Keep the SQL console disabled unless operationally required.
- Configure the reverse proxy to overwrite forwarded headers. Only then enable `TRUST_PROXY_HEADERS`.
- Serve traffic over HTTPS and restrict access to administrative routes and the database.
- Configure monitoring, log retention, backup rotation, and an incident response process.
- Review dependency advisories and run the quality checks before each release.

## Project layout

- `src/app/` — localized pages and API routes
- `src/components/` — React UI
- `src/server/actions/` — server-side mutations
- `src/server/queries/` — database queries
- `src/server/permissions.ts` — role and active-account checks
- `src/pdf/` — PDF generation
- `db/migrations/` — ordered PostgreSQL migrations
- `db/seed/` — initial seed scripts
