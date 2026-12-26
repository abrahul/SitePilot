# Site Manager architecture

## Current state
Empty repository. No existing data or code to preserve.

## Architecture and delivery
Next.js App Router, TypeScript, Tailwind, PostgreSQL and Prisma. Server actions validate with Zod. Server components read through scoped helpers. Phase 1: authentication, organization, users/roles, projects, clients, vendors, categories, financial accounts, navigation, seed. Next slices: daily site log and attendance; expenses and bills; payment and advance ledgers; materials; procurement; contractors; budgets, profitability and reports. Keep each slice runnable.

## Entity design
Organization owns all business records. User belongs to organization; ProjectMember grants manager/supervisor/viewer access to assigned projects. Project belongs to Client. Expense belongs to Project and Category, optionally Vendor. VendorPayment belongs to one Expense, Vendor and Account. ClientReceipt belongs to Project, Client and Account. AccountTransaction captures actual cash movement. AuditLog captures writes. Money uses Decimal(18,2). Composite tenant indexes support scoped reads. No cross-organization lookup by bare ID.

## Permissions
OWNER: all operations. ACCOUNTANT: finance, clients, vendors, accounts; project read. PROJECT_MANAGER: assigned project read/write and expense entry; no profit. SITE_SUPERVISOR: assigned project read and site entry; no company finance. VIEWER: assigned project read only. Central permission helper enforces server-side checks. Session cookie carries random token; database stores SHA-256 hash. No public registration.

## Financial rules
Expense = incurred project cost. VendorPayment = cash out and reduction of payable, never extra cost. ClientReceipt = cash in, never negative expense. Account transfer = paired cash entries, no revenue or cost. Site advance = cash out and employee receivable, expense only after settlement. `vendorPayable = approved expense amount - payments`; `actualCost = approved project expenses`; `projectedFinalCost = actualCost + estimated remaining cost`; `projectedProfit = revised contract revenue - projectedFinalCost`. Contract value less receipts is uncollected contract balance, not due receivable before billing. Use transactions and bounded payments. Void instead of deleting financial records.

## Routes
`/login`, `/dashboard`, `/today`, `/projects`, `/projects/[id]`, `/clients`, `/vendors`, `/expenses`, `/accounts`, `/settings/users`, `/settings/categories`. Planned project tabs and reports follow supplied specification.

## Migration and risks
No legacy data. Initial migration from Prisma schema. Production uses `prisma migrate deploy`; seed once with explicit admin credentials. Requires real PostgreSQL connection. Private object storage with signed URLs, MIME/size validation and tenant-scoped metadata planned for bill/photo slice. India/Kerala, INR, Asia/Kolkata defaults. Manager profit restriction is default. Until billing milestones exist, only uncollected contract balance can be shown.

## Current release boundary
Daily reports, photos, workers, attendance, site advances, material stock, uploads, billing milestones and profitability forecasts are not implemented. Current app must not be used as a complete financial system. Cross-organization references are checked in server actions; composite tenant foreign keys or PostgreSQL row-level security remain necessary before multi-company production use. Login rate limiting and live database integration tests are also outstanding.

