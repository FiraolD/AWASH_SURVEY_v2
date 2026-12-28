# Production deployment

## Requirements
- Docker with Compose, or Node.js 22 and PostgreSQL 17 with its client tools
- An HTTPS reverse proxy in front of port 3099
- Build machine access to registry.npmjs.org and cdn.sheetjs.com

## `.env`
| Variable | Value |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | database account; URL-safe characters |
| `AUTH_SECRET` | random, at least 32 characters |
| `APP_URL`, `AUTH_URL` | public `https://` address; localhost is refused |
| `TRUST_PROXY_HEADERS` | `true` only if the proxy overwrites `X-Forwarded-For`. With `false`, repeated wrong passwords lock a username for every address |
| `ALLOW_SQL_CONSOLE` | leave `false` |

Keep the same `AUTH_SECRET` for the life of the system: printed QR codes are signed with it.

## First start with existing data
```sh
docker compose up -d db
docker compose cp awash_survey_v2_migrated.dump db:/tmp/data.dump
docker compose exec db sh -c 'pg_restore -U "$POSTGRES_USER" -d survey_spare --no-owner --single-transaction --exit-on-error /tmp/data.dump'
docker compose up -d --build
```
The database must be empty before `pg_restore`. `migrate` runs before the app on every start.
For a new installation without data, set the `INITIAL_ADMIN_*` variables, start, then run
`docker compose run --rm migrate node ./node_modules/tsx/dist/cli.mjs db/seed/seed.ts`.

The database must use UTF8 encoding (the Compose database does).

## Upgrading
1. Take a backup.
2. `git pull && docker compose up -d --build`
3. Check `curl http://127.0.0.1:3099/api/health` returns `"status":"ok"`.

## Backups
- The `backup` service writes a full dump to `./backups` daily and keeps 14 days.
- **Copy that folder to another machine.** A backup on the same disk does not survive a disk failure.
- Watch `docker compose logs backup` for `BACKUP FAILED`.
- Without Docker: schedule `npm run db:backup` (Task Scheduler or cron). It needs `pg_dump` and `pg_restore` on `PATH`.
- Dumps contain personal data and password hashes. Restrict access.

## Restore
Restores go into an **empty** database, so the current one is never overwritten.
```sh
docker compose stop app
docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" -T template0 -E UTF8 survey_restored'
docker compose cp backups/FILE.dump db:/tmp/r.dump
docker compose exec db sh -c 'pg_restore -U "$POSTGRES_USER" -d survey_restored --no-owner --single-transaction --exit-on-error /tmp/r.dump'
```
Then rename the databases (or change the database name in `docker-compose.yml`) and start the app.
Without Docker: `npm run db:restore -- backups/FILE.dump postgres://user:password@host:5432/survey_restored`

Test a restore every month.

The restore button in the app replaces all current data, signs everyone out and accepts files up to
200 MB. Use it for small systems only; `pg_dump` backups are the primary ones. A reverse proxy may
need its upload limit raised (nginx: `client_max_body_size 200m`).

## Go-live checklist
- [ ] Trial run on a spare machine with a copy of the data
- [ ] `docker compose up` succeeds and health is `ok`
- [ ] Sign in; create, finalize, print and download a report
- [ ] A backup file appears and a test restore works
- [ ] Administrator passwords changed
- [ ] Backup copies leave the server

## Demo on Vercel (sample data only)

Do not load real customer data here. Ethiopia's Proclamation 1321/2024 (Art. 22)
requires data collected in Ethiopia to be stored in Ethiopia.

1. Create an empty PostgreSQL database with a hosting provider and copy its pooled connection string.
2. From your PC (PowerShell), create the tables and a first admin:

       $env:DATABASE_URL="<connection string>"
       $env:DATABASE_SSL="require"
       $env:INITIAL_ADMIN_PASSWORD="<at least 16 characters>"
       npm run db:migrate
       npm run db:seed

3. Import the GitHub repository into Vercel (framework: Next.js).
4. Set environment variables: DATABASE_URL, DATABASE_SSL=require, AUTH_SECRET
   (32+ random characters), APP_URL (the https address of the deployment).
5. Deploy. Redeploy after changing APP_URL.

Limits on Vercel: restoring a large backup through the web page fails (request size
limit; use db:restore), and login and export rate limits apply per server instance.
The Hobby plan is for non-commercial use only.
