-- CreateEnum
CREATE TYPE "ExpensePaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'ADVANCE', 'CANCELLED');

-- AlterEnum
ALTER TYPE "LedgerSource" ADD VALUE 'DIRECT_EXPENSE_PAYMENT';

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "payeeName" TEXT,
ADD COLUMN     "paymentStatus" "ExpensePaymentStatus" NOT NULL DEFAULT 'UNPAID';

-- AlterTable
ALTER TABLE "AccountTransaction" ADD COLUMN     "directExpensePaymentId" TEXT;

-- CreateTable
CREATE TABLE "ExpenseAttachment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "storageProvider" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "ocrVendor" TEXT,
    "ocrInvoiceNumber" TEXT,
    "ocrAmount" DECIMAL(18,2),
    "ocrTax" DECIMAL(18,2),
    "ocrConfidence" DECIMAL(5,4),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectExpensePayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DirectExpensePayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseAttachment_storageKey_key" ON "ExpenseAttachment"("storageKey");

-- CreateIndex
CREATE INDEX "ExpenseAttachment_organizationId_expenseId_createdAt_idx" ON "ExpenseAttachment"("organizationId", "expenseId", "createdAt");

-- CreateIndex
CREATE INDEX "DirectExpensePayment_organizationId_expenseId_date_idx" ON "DirectExpensePayment"("organizationId", "expenseId", "date");

-- CreateIndex
CREATE INDEX "Expense_organizationId_paymentStatus_date_idx" ON "Expense"("organizationId", "paymentStatus", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AccountTransaction_directExpensePaymentId_key" ON "AccountTransaction"("directExpensePaymentId");

-- AddForeignKey
ALTER TABLE "ExpenseAttachment" ADD CONSTRAINT "ExpenseAttachment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseAttachment" ADD CONSTRAINT "ExpenseAttachment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseAttachment" ADD CONSTRAINT "ExpenseAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectExpensePayment" ADD CONSTRAINT "DirectExpensePayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectExpensePayment" ADD CONSTRAINT "DirectExpensePayment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectExpensePayment" ADD CONSTRAINT "DirectExpensePayment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "FinancialAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountTransaction" ADD CONSTRAINT "AccountTransaction_directExpensePaymentId_fkey" FOREIGN KEY ("directExpensePaymentId") REFERENCES "DirectExpensePayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Preserve the settlement state of Phase 1 invoices.
UPDATE "Expense" SET "paymentStatus" = 'CANCELLED' WHERE "status" = 'VOID';
UPDATE "Expense" AS e SET "paymentStatus" = CASE WHEN p.paid >= e."amount" THEN 'PAID'::"ExpensePaymentStatus" WHEN p.paid > 0 THEN 'PARTIALLY_PAID'::"ExpensePaymentStatus" ELSE 'UNPAID'::"ExpensePaymentStatus" END
FROM (SELECT "expenseId", SUM("amount") AS paid FROM "VendorPayment" GROUP BY "expenseId") AS p
WHERE e."id" = p."expenseId" AND e."status" <> 'VOID';
