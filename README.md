# Site Manager

Construction site and expense tracker. Phases 1 and 2 implemented: projects, expense and payment ledgers, daily site operations, progress, workers, attendance, and private photos. PostgreSQL required.

## Run locally

1. Install Node.js 22+ and PostgreSQL 14+.
2. `npm install`
3. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (12+ characters).
4. `npm run db:migrate`
5. `npm run db:seed`
6. `npm run dev`

Open `http://localhost:3000` and sign in with seed admin. Seed is idempotent and loads Kooraveettil Builders, three projects, 28 default construction stages, three workers, attendance, a daily report, clients, vendors, categories, accounts and example financial records. Do not use demo data in a production company database.

## Daily operations

- Open a project for Progress, Daily reports, Labour, Photos and Timeline.
- Owners configure stage names and order in Settings → Stages. New projects copy active stages; existing projects can add stages from Progress.
- Attendance accrues direct and daily wage labour cost. The per-day wage can be overridden when marking attendance. Contractor and monthly staff costs belong in expense invoices.
- Labour reports support weekly, monthly or custom ranges.
- Daily reports link attendance, expenses and photos for the same site/date. Uploading photos before a report also links them when that report is created.
- Photos use a private S3 bucket when `S3_BUCKET` is set. Local development stores photos under `.local-uploads/`, served only through an authenticated route. Production requires `S3_BUCKET` and `S3_REGION`; AWS credentials use the standard SDK credential chain. `S3_ENDPOINT` is optional for compatible storage. The bucket must remain private.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Deployment

Set `DATABASE_URL` in Vercel with a pooled PostgreSQL connection. Run `npm run db:deploy` as a deployment migration step. Set private photo storage credentials and bucket variables. Keep seed credentials private. App has no public signup. See `docs/architecture.md` for data and financial rules.

