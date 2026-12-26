# Site Manager architecture

## Stack and scope

Next.js App Router, TypeScript, Tailwind, PostgreSQL, Prisma and Zod. Phases 1–3 cover projects and users, daily site reports, stages and progress, workers and attendance, private photos, expenses, bills, categories, vendor links, payment status and project cost dashboards. Later phases cover advance reconciliation, materials, procurement, billing and profitability.

## Data and access

Organization owns business records. ProjectMember limits manager, supervisor and viewer access to assigned projects. Expense belongs to a Project and Category, with an optional Vendor or direct payee. ExpenseAttachment stores private bill metadata and reserved OCR fields. VendorPayment and DirectExpensePayment settle an Expense from a FinancialAccount; each creates one AccountTransaction. ClientReceipt creates cash in. All server actions check role and organization; project reads use scoped queries. AuditLog records financial writes. Money uses Decimal(18,2).

OWNER has all operations. ACCOUNTANT manages finance. PROJECT_MANAGER and SITE_SUPERVISOR can enter expenses for assigned sites; entries over ₹10,000 need finance approval before payment. VIEWER has read-only site access and cannot open expense or bill routes. Sessions use random tokens with SHA-256 hashes in the database. There is no public registration.

## Financial rules

Expense is incurred project cost. VendorPayment and DirectExpensePayment are cash out and reduce the expense balance; they never add cost again. Direct attendance wages add labour cost. ClientReceipt is cash in, not negative expense. Account transfers move cash without revenue or cost. Advances require a separate receivable and later reconciliation; the `ADVANCE` payment state is reserved. Cancel unpaid expenses instead of deleting records. Payments are bounded by the outstanding amount inside serializable transactions.

## Storage and migration

Bills and site photos use private S3 storage in production, with authenticated tenant and project scoped download routes. Local development uses `.local-uploads/`. Bill uploads accept JPEG, PNG, WebP and PDF with content checks, up to three files of 10 MB per upload. OCR fields are present for future use; extraction is not implemented.

Run `prisma migrate deploy` against a real PostgreSQL database and seed with explicit admin credentials. Cross-organization references are checked in actions; composite tenant foreign keys or PostgreSQL row-level security remain necessary before multi-company production use. Login rate limiting and live database integration tests are outstanding.
