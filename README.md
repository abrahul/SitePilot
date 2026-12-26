# Site Manager

Construction site and expense tracker. Phases 1–3 implemented: projects, daily site operations, progress, workers, attendance, private photos, expense entry, bills, payment status, and project cost dashboards. PostgreSQL required.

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
- Photos and bills use a private S3 bucket when `S3_BUCKET` is set. Local development stores files under `.local-uploads/`, served only through authenticated routes. Production requires `S3_BUCKET` and `S3_REGION`; AWS credentials use the standard SDK credential chain. `S3_ENDPOINT` is optional for compatible storage. The bucket must remain private.

## Expenses

- Use Expenses → Quick expense for a site cost. Pick a project and category, then a vendor or payee. Choose unpaid or paid now; paid entries require an account and create a matching cash transaction.
- Attach at least one JPEG, PNG, WebP, or PDF bill when entering an expense, up to three files of 10 MB per upload. Bills remain private. Invoice and tax fields are entered manually; OCR fields are reserved for a future release.
- Open an expense to add bills, approve a pending entry, record partial or full payment, or cancel an unpaid entry. Managers and supervisors submit entries above ₹10,000 for finance approval.
- Filter by project, vendor, category, approval, payment status, dates, or search text. Project → Costs shows expense and direct labour totals, category and stage breakdowns, vendor costs, and cash paid.
- Expenses count as project cost. Payments reduce outstanding balances and account cash; they do not add cost again. `ADVANCE` is reserved for the later advance reconciliation workflow.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Deployment

Set `DATABASE_URL` in Vercel with a pooled PostgreSQL connection. Run `npm run db:deploy` as a deployment migration step. Set private photo and bill storage credentials and bucket variables. Keep seed credentials private. App has no public signup. See `docs/architecture.md` for data and financial rules.

