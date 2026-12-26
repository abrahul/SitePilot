"use server";

import { randomBytes } from "node:crypto";
import { Prisma, type PaymentMethod } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertPermission, assertProjectAccess } from "@/lib/permissions";
import { billType, cleanBillName, removeBill, saveBill } from "@/lib/bill-storage";
import { paymentState } from "@/lib/bill-utils";
import { decimal, nonnegativeDecimal } from "@/lib/format";
import { sumMoney } from "@/lib/finance";
import { expenseInput } from "@/lib/validation";
import { indianDate } from "@/lib/site-utils";

const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (text: string) => text || null;
const fail = (path: string, error: unknown): never => {
  const message = error instanceof z.ZodError ? "Check required fields and formats." : error instanceof Prisma.PrismaClientKnownRequestError ? "Could not save this record. Check for duplicates." : error instanceof Error ? error.message : "Could not save. Try again.";
  redirect(`${path}?error=${encodeURIComponent(message)}`);
};
type Saved = { key: string; provider: "s3" | "local"; mime: string; size: number; name: string };
async function storeBills(form: FormData, organizationId: string, projectId: string, required = false) {
  const raw = form.getAll("bills");
  if (raw.some(item => !(item instanceof File))) throw new Error("Choose image or PDF bills.");
  const files = (raw as File[]).filter(file => file.size > 0);
  if ((required && !files.length) || files.length > 3 || files.some(file => file.size > 10 * 1024 * 1024)) throw new Error("Choose up to 3 bills, 10 MB each.");
  const saved: Saved[] = [];
  try {
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer()); const type = billType(bytes);
      if (!type) throw new Error("Bills must be JPEG, PNG, WebP or PDF.");
      const uploaded = await saveBill(organizationId, projectId, bytes, type.mime, type.ext);
      saved.push({ ...uploaded, mime: type.mime, size: bytes.length, name: cleanBillName(file.name) });
    }
    return saved;
  } catch (error) { await Promise.all(saved.map(item => removeBill(item.key, item.provider).catch(() => {}))); throw error; }
}
async function cleanup(files: Saved[]) { await Promise.all(files.map(file => removeBill(file.key, file.provider).catch(() => {}))); }

export async function createExpense(form: FormData) {
  const user = await requireUser(); let saved: Saved[] = []; let expenseId = "";
  try {
    assertPermission(user, "createExpense");
    const fields = ["projectId", "vendorId", "payeeName", "categoryId", "projectStageId", "date", "description", "amount", "taxAmount", "invoiceNumber", "invoiceDate", "notes", "initialPayment", "paymentMethod", "accountId"];
    const input = expenseInput.parse(Object.fromEntries(fields.map(key => [key, value(form, key)])));
    await assertProjectAccess(user, input.projectId);
    const amount = decimal(input.amount), tax = nonnegativeDecimal(input.taxAmount || "0");
    if (tax.gt(amount)) throw new Error("Tax cannot exceed total amount.");
    const category = await db.expenseCategory.findFirst({ where: { id: input.categoryId, organizationId: user.organizationId, active: true }, include: { parent: true } });
    if (!category || (category.parentId && (!category.parent || !category.parent.active))) throw new Error("Category not found.");
    if (!category.parentId) throw new Error("Choose a subcategory.");
    if (input.vendorId && !(await db.vendor.findFirst({ where: { id: input.vendorId, organizationId: user.organizationId, active: true } }))) throw new Error("Vendor not found.");
    if (!input.vendorId && !input.payeeName) throw new Error("Choose a vendor or enter the payee.");
    if (input.projectStageId && !(await db.projectStage.findFirst({ where: { id: input.projectStageId, projectId: input.projectId, organizationId: user.organizationId } }))) throw new Error("Stage does not belong to this project.");
    const approval = amount.gt(10000) && user.role !== "OWNER" && user.role !== "ACCOUNTANT" ? "PENDING_APPROVAL" : "APPROVED";
    if (input.initialPayment === "PAID" && approval !== "APPROVED") throw new Error("Submit large expenses for approval before recording payment.");
    if (input.initialPayment === "PAID" && (input.paymentMethod === "CREDIT" || !input.accountId)) throw new Error("Select payment method and account for a paid expense.");
    const account = input.initialPayment === "PAID" ? await db.financialAccount.findFirst({ where: { id: input.accountId, organizationId: user.organizationId, active: true } }) : null;
    if (input.initialPayment === "PAID" && !account) throw new Error("Payment account not found.");
    saved = await storeBills(form, user.organizationId, input.projectId, true);
    const number = `EXP-${new Date().getFullYear()}-${randomBytes(5).toString("hex").toUpperCase()}`;
    const when = indianDate(input.date);
    expenseId = await db.$transaction(async tx => {
      const expense = await tx.expense.create({ data: { organizationId: user.organizationId, number, projectId: input.projectId, projectStageId: optional(input.projectStageId ?? ""), vendorId: optional(input.vendorId ?? ""), payeeName: optional(input.payeeName ?? ""), categoryId: input.categoryId, date: when, description: input.description || `${category.name} expense`, amount, taxAmount: tax, invoiceNumber: optional(input.invoiceNumber ?? ""), invoiceDate: input.invoiceDate ? indianDate(input.invoiceDate) : null, notes: optional(input.notes ?? ""), paymentMethod: input.initialPayment === "PAID" ? input.paymentMethod : "CREDIT", paymentStatus: input.initialPayment, status: approval, createdById: user.id, approvedById: approval === "APPROVED" ? user.id : null } });
      for (const file of saved) {
        const attachment = await tx.expenseAttachment.create({ data: { organizationId: user.organizationId, expenseId: expense.id, uploadedById: user.id, storageKey: file.key, storageProvider: file.provider, fileName: file.name, mimeType: file.mime, sizeBytes: file.size } });
        await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ExpenseAttachment", entityId: attachment.id, action: "CREATE" } });
      }
      if (input.initialPayment === "PAID" && account) {
        const method = input.paymentMethod as PaymentMethod;
        if (expense.vendorId) {
          const payment = await tx.vendorPayment.create({ data: { organizationId: user.organizationId, expenseId: expense.id, vendorId: expense.vendorId, accountId: account.id, amount, method, date: when } });
          await tx.accountTransaction.create({ data: { organizationId: user.organizationId, accountId: account.id, direction: "OUT", source: "VENDOR_PAYMENT", amount, date: when, vendorPaymentId: payment.id } });
        } else {
          const payment = await tx.directExpensePayment.create({ data: { organizationId: user.organizationId, expenseId: expense.id, accountId: account.id, amount, method, date: when } });
          await tx.accountTransaction.create({ data: { organizationId: user.organizationId, accountId: account.id, direction: "OUT", source: "DIRECT_EXPENSE_PAYMENT", amount, date: when, directExpensePaymentId: payment.id } });
        }
      }
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Expense", entityId: expense.id, action: "CREATE", after: { number, amount: amount.toString(), paymentStatus: input.initialPayment } } });
      return expense.id;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) { await cleanup(saved); fail("/expenses", error); }
  revalidatePath("/expenses"); revalidatePath("/dashboard"); revalidatePath("/accounts"); redirect(`/expenses/${expenseId}?success=Expense%20recorded.`);
}

export async function attachExpenseBills(form: FormData) {
  const user = await requireUser(); const expenseId = value(form, "expenseId"); const route = `/expenses/${expenseId}`; let saved: Saved[] = [];
  try {
    assertPermission(user, "createExpense");
    const expense = await db.expense.findFirst({ where: { id: expenseId, organizationId: user.organizationId, status: { not: "VOID" } } });
    if (!expense) throw new Error("Expense not found.");
    await assertProjectAccess(user, expense.projectId);
    saved = await storeBills(form, user.organizationId, expense.projectId, true);
    await db.$transaction(async tx => {
      for (const file of saved) {
        const attachment = await tx.expenseAttachment.create({ data: { organizationId: user.organizationId, expenseId, uploadedById: user.id, storageKey: file.key, storageProvider: file.provider, fileName: file.name, mimeType: file.mime, sizeBytes: file.size } });
        await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ExpenseAttachment", entityId: attachment.id, action: "CREATE" } });
      }
    });
  } catch (error) { await cleanup(saved); fail(route, error); }
  revalidatePath(route); revalidatePath("/expenses"); redirect(`${route}?success=Bills%20uploaded.`);
}

export async function settleExpense(form: FormData) {
  const user = await requireUser(); const expenseId = value(form, "expenseId"); const route = `/expenses/${expenseId}`;
  try {
    assertPermission(user, "manageFinance");
    const amount = decimal(value(form, "amount")); const accountId = value(form, "accountId"), reference = value(form, "reference");
    const method = value(form, "method") as PaymentMethod;
    if (!["CASH","UPI","BANK_TRANSFER","CHEQUE","OTHER"].includes(method)) throw new Error("Select a payment method.");
    await db.$transaction(async tx => {
      const expense = await tx.expense.findFirst({ where: { id: expenseId, organizationId: user.organizationId, status: "APPROVED" } });
      const account = await tx.financialAccount.findFirst({ where: { id: accountId, organizationId: user.organizationId, active: true } });
      if (!expense || !account) throw new Error("Approved expense or account not found.");
      const [vendor, direct] = await Promise.all([
        tx.vendorPayment.aggregate({ where: { organizationId: user.organizationId, expenseId }, _sum: { amount: true } }),
        tx.directExpensePayment.aggregate({ where: { organizationId: user.organizationId, expenseId }, _sum: { amount: true } }),
      ]);
      const paid = sumMoney([vendor._sum.amount ?? 0, direct._sum.amount ?? 0]);
      if (amount.gt(expense.amount.minus(paid))) throw new Error("Payment exceeds outstanding balance.");
      const when = new Date();
      if (expense.vendorId) {
        const payment = await tx.vendorPayment.create({ data: { organizationId: user.organizationId, expenseId, vendorId: expense.vendorId, accountId, amount, method, reference: optional(reference), date: when } });
        await tx.accountTransaction.create({ data: { organizationId: user.organizationId, accountId, direction: "OUT", source: "VENDOR_PAYMENT", amount, date: when, vendorPaymentId: payment.id } });
      } else {
        const payment = await tx.directExpensePayment.create({ data: { organizationId: user.organizationId, expenseId, accountId, amount, method, reference: optional(reference), date: when } });
        await tx.accountTransaction.create({ data: { organizationId: user.organizationId, accountId, direction: "OUT", source: "DIRECT_EXPENSE_PAYMENT", amount, date: when, directExpensePaymentId: payment.id } });
      }
      await tx.expense.update({ where: { id: expenseId }, data: { paymentStatus: paymentState(expense.status, expense.amount, paid.plus(amount)), paymentMethod: method } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Expense", entityId: expenseId, action: "PAYMENT", after: { amount: amount.toString(), method, accountId } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) { fail(route, error); }
  revalidatePath(route); revalidatePath("/expenses"); revalidatePath("/accounts"); revalidatePath("/vendors"); redirect(`${route}?success=Payment%20recorded.`);
}

export async function voidExpense(form: FormData) {
  const user = await requireUser(); const expenseId = value(form, "expenseId"); const route = `/expenses/${expenseId}`;
  try {
    assertPermission(user, "manageFinance");
    const reason = value(form, "reason"); if (reason.length < 3 || reason.length > 500) throw new Error("Enter a cancellation reason.");
    await db.$transaction(async tx => {
      const expense = await tx.expense.findFirst({ where: { id: expenseId, organizationId: user.organizationId, status: { not: "VOID" } } });
      if (!expense) throw new Error("Expense not found.");
      const [vendors, direct] = await Promise.all([tx.vendorPayment.count({ where: { expenseId } }), tx.directExpensePayment.count({ where: { expenseId } })]);
      if (vendors + direct > 0) throw new Error("Paid expenses need a reversal before cancellation.");
      await tx.expense.update({ where: { id: expenseId }, data: { status: "VOID", paymentStatus: "CANCELLED", voidReason: reason } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Expense", entityId: expenseId, action: "VOID", after: { reason } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) { fail(route, error); }
  revalidatePath(route); revalidatePath("/expenses"); revalidatePath("/dashboard"); redirect(`${route}?success=Expense%20cancelled.`);
}
