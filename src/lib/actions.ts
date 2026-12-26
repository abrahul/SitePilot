"use server";

import { hash as hashPassword, compare } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { createSession, destroySession, requireUser } from "@/lib/auth";
import { assertPermission, assertProjectAccess } from "@/lib/permissions";
import { accountInput, categoryInput, clientInput, projectInput, vendorInput } from "@/lib/validation";
import { decimal, nonnegativeDecimal } from "@/lib/format";
import { paymentState } from "@/lib/bill-utils";

const val = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (value: string) => value || null;
const errorText = (error: unknown) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code === "P2002" ? "This record already exists." : "Database could not save this record. Please try again.";
  if (error instanceof Prisma.PrismaClientUnknownRequestError || error instanceof Prisma.PrismaClientInitializationError) return "Database unavailable. Please try again.";
  if (error instanceof Error && error.name === "ZodError") return "Check required fields and formats.";
  if (error instanceof Error && !error.message.startsWith("Invalid")) return error.message;
  return "Could not save. Check fields and try again.";
};
const goError = (route: string, error: unknown): never => redirect(`${route}?error=${encodeURIComponent(errorText(error))}`);

export async function login(form: FormData) {
  const email = val(form, "email").toLowerCase();
  const password = val(form, "password");
  let user;
  try { user = await db.user.findUnique({ where: { email } }); } catch { redirect("/login?error=Database%20unavailable."); }
  if (!user || !user.active || !(await compare(password, user.passwordHash))) redirect("/login?error=Invalid%20email%20or%20password.");
  await createSession(user.id, user.organizationId);
  redirect("/dashboard");
}

export async function logout() { await destroySession(); redirect("/login"); }

export async function createClient(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageProjects");
    const input = clientInput.parse({ name: val(form, "name"), phone: val(form, "phone"), email: val(form, "email"), address: val(form, "address") });
    const record = await db.client.create({ data: { organizationId: user.organizationId, ...input }, select: { id: true } });
    await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Client", entityId: record.id, action: "CREATE" } });
  } catch (error) { goError("/clients", error); }
  revalidatePath("/clients"); redirect("/clients?success=Client%20added.");
}

export async function createVendor(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageFinance");
    const input = vendorInput.parse({ name: val(form, "name"), type: val(form, "type"), phone: val(form, "phone"), gstNumber: val(form, "gstNumber") });
    const record = await db.vendor.create({ data: { organizationId: user.organizationId, ...input }, select: { id: true } });
    await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Vendor", entityId: record.id, action: "CREATE" } });
  } catch (error) { goError("/vendors", error); }
  revalidatePath("/vendors"); redirect("/vendors?success=Vendor%20added.");
}

export async function createProject(form: FormData) {
  const user = await requireUser();
  let projectId = "";
  try {
    assertPermission(user, "manageProjects");
    const input = projectInput.parse(Object.fromEntries(["name", "code", "clientId", "district", "address", "contractValue", "estimatedCost", "status"].map(key => [key, val(form, key)])));
    const client = await db.client.findFirst({ where: { id: input.clientId, organizationId: user.organizationId } });
    if (!client) throw new Error("Client not found in your company.");
    const contractValue = nonnegativeDecimal(input.contractValue);
    const estimatedCost = nonnegativeDecimal(input.estimatedCost);
    projectId = await db.$transaction(async tx => {
      const stages = await tx.constructionStage.findMany({ where: { organizationId: user.organizationId, active: true }, orderBy: { sortOrder: "asc" } });
      const record = await tx.project.create({ data: { organizationId: user.organizationId, name: input.name, code: input.code.toUpperCase(), clientId: input.clientId, district: optional(input.district ?? ""), address: optional(input.address ?? ""), contractValue, estimatedCost, status: input.status, currentStage: stages[0]?.name ?? null } });
      if (stages.length) await tx.projectStage.createMany({ data: stages.map(stage => ({ organizationId: user.organizationId, projectId: record.id, stageId: stage.id })) });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Project", entityId: record.id, action: "CREATE" } });
      return record.id;
    });
  } catch (error) { goError("/projects", error); }
  revalidatePath("/projects"); redirect(`/projects/${projectId}`);
}

export async function createCategory(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageSettings");
    const input = categoryInput.parse({ name: val(form, "name"), parentId: val(form, "parentId") });
    if (input.parentId && !(await db.expenseCategory.findFirst({ where: { id: input.parentId, organizationId: user.organizationId, parentId: null, active: true } }))) throw new Error("Parent category not found.");
    if (await db.expenseCategory.findFirst({ where: { organizationId: user.organizationId, name: input.name, parentId: optional(input.parentId ?? "") } })) throw new Error("Category already exists.");
    await db.$transaction(async tx => {
      const category = await tx.expenseCategory.create({ data: { organizationId: user.organizationId, name: input.name, parentId: optional(input.parentId ?? "") } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ExpenseCategory", entityId: category.id, action: "CREATE" } });
    });
  } catch (error) { goError("/settings/categories", error); }
  revalidatePath("/settings/categories"); redirect("/settings/categories?success=Category%20added.");
}

export async function createAccount(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageFinance");
    const input = accountInput.parse({ name: val(form, "name"), type: val(form, "type"), openingBalance: val(form, "openingBalance") });
    await db.financialAccount.create({ data: { organizationId: user.organizationId, name: input.name, type: input.type, openingBalance: nonnegativeDecimal(input.openingBalance) } });
  } catch (error) { goError("/accounts", error); }
  revalidatePath("/accounts"); redirect("/accounts?success=Account%20added.");
}

export async function createUser(form: FormData) {
  const actor = await requireUser();
  try {
    assertPermission(actor, "manageUsers");
    const name = val(form, "name"); const email = val(form, "email").toLowerCase(); const password = val(form, "password");
    const role = val(form, "role") as "OWNER" | "PROJECT_MANAGER" | "SITE_SUPERVISOR" | "ACCOUNTANT" | "VIEWER";
    const projectId = val(form, "projectId");
    if (name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 12 || !["OWNER", "PROJECT_MANAGER", "SITE_SUPERVISOR", "ACCOUNTANT", "VIEWER"].includes(role)) throw new Error("Enter name, valid email, role and password of at least 12 characters.");
    if (projectId) await assertProjectAccess(actor, projectId);
    const result = await db.$transaction(async tx => {
      const user = await tx.user.create({ data: { organizationId: actor.organizationId, name, email, passwordHash: await hashPassword(password, 12), role } });
      if (projectId) await tx.projectMember.create({ data: { organizationId: actor.organizationId, projectId, userId: user.id } });
      await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorId: actor.id, entity: "User", entityId: user.id, action: "CREATE" } });
      return user;
    });
    void result;
  } catch (error) { goError("/settings/users", error); }
  revalidatePath("/settings/users"); redirect("/settings/users?success=User%20added.");
}

export async function approveExpense(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageFinance");
    const expense = await db.expense.findFirst({ where: { id: val(form,"expenseId"), organizationId: user.organizationId, status: "PENDING_APPROVAL" } });
    if (!expense) throw new Error("Pending expense not found.");
    await db.$transaction([
      db.expense.update({ where: { id: expense.id }, data: { status: "APPROVED", approvedById: user.id } }),
      db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Expense", entityId: expense.id, action: "APPROVE" } }),
    ]);
  } catch (error) { goError("/expenses", error); }
  revalidatePath("/expenses"); redirect("/expenses?success=Expense%20approved.");
}

export async function createVendorPayment(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageFinance");
    const expenseId = val(form,"expenseId"), accountId = val(form,"accountId"), reference = val(form,"reference");
    const amount = decimal(val(form,"amount"));
    const method = val(form,"method") as "CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE";
    if (!["CASH","UPI","BANK_TRANSFER","CHEQUE"].includes(method)) throw new Error("Select a payment method.");
    await db.$transaction(async tx => {
      const expense = await tx.expense.findFirst({ where: { id: expenseId, organizationId: user.organizationId, status: "APPROVED", vendorId: { not: null } } });
      const account = await tx.financialAccount.findFirst({ where: { id: accountId, organizationId: user.organizationId, active: true } });
      if (!expense || !expense.vendorId || !account) throw new Error("Expense or account not found.");
      const paid = await tx.vendorPayment.aggregate({ where: { organizationId: user.organizationId, expenseId }, _sum: { amount: true } });
      if (amount.gt(expense.amount.minus(paid._sum.amount ?? 0))) throw new Error("Payment exceeds outstanding supplier balance.");
      const payment = await tx.vendorPayment.create({ data: { organizationId: user.organizationId, expenseId, vendorId: expense.vendorId, accountId, amount, method, reference: optional(reference), date: new Date() } });
      await tx.accountTransaction.create({ data: { organizationId: user.organizationId, accountId, direction: "OUT", source: "VENDOR_PAYMENT", amount, date: payment.date, vendorPaymentId: payment.id } });
      await tx.expense.update({ where: { id: expenseId }, data: { paymentStatus: paymentState(expense.status, expense.amount, (paid._sum.amount ?? new Prisma.Decimal(0)).plus(amount)), paymentMethod: method } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "VendorPayment", entityId: payment.id, action: "CREATE", after: { amount: amount.toString(), expenseId } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) { goError("/vendors/payments", error); }
  revalidatePath("/vendors"); revalidatePath("/accounts"); revalidatePath("/expenses"); redirect("/vendors/payments?success=Supplier%20payment%20recorded.");
}

export async function createClientReceipt(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageFinance");
    const projectId = val(form,"projectId"), accountId = val(form,"accountId"), reference = val(form,"reference");
    const amount = decimal(val(form,"amount"));
    const method = val(form,"method") as "CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE";
    if (!["CASH","UPI","BANK_TRANSFER","CHEQUE"].includes(method)) throw new Error("Select a payment method.");
    await db.$transaction(async tx => {
      const project = await tx.project.findFirst({ where: { id: projectId, organizationId: user.organizationId } });
      const account = await tx.financialAccount.findFirst({ where: { id: accountId, organizationId: user.organizationId, active: true } });
      if (!project || !account) throw new Error("Project or account not found.");
      const receipt = await tx.clientReceipt.create({ data: { organizationId: user.organizationId, projectId, clientId: project.clientId, accountId, amount, method, reference: optional(reference), date: new Date() } });
      await tx.accountTransaction.create({ data: { organizationId: user.organizationId, accountId, direction: "IN", source: "CLIENT_RECEIPT", amount, date: receipt.date, clientReceiptId: receipt.id } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ClientReceipt", entityId: receipt.id, action: "CREATE", after: { amount: amount.toString(), projectId } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) { goError("/clients/receipts", error); }
  revalidatePath("/clients"); revalidatePath("/accounts"); revalidatePath("/dashboard"); redirect("/clients/receipts?success=Client%20receipt%20recorded.");
}

export async function assignUserProject(form: FormData) {
  const actor = await requireUser();
  try {
    assertPermission(actor, "manageUsers");
    const userId = val(form,"userId"), projectId = val(form,"projectId");
    const [user, project] = await Promise.all([
      db.user.findFirst({ where: { id: userId, organizationId: actor.organizationId, active: true } }),
      db.project.findFirst({ where: { id: projectId, organizationId: actor.organizationId } }),
    ]);
    if (!user || !project) throw new Error("User or project not found.");
    await db.projectMember.upsert({ where: { projectId_userId: { projectId, userId } }, update: {}, create: { organizationId: actor.organizationId, projectId, userId } });
    await db.auditLog.create({ data: { organizationId: actor.organizationId, actorId: actor.id, entity: "ProjectMember", entityId: `${projectId}:${userId}`, action: "ASSIGN" } });
  } catch (error) { goError("/settings/users", error); }
  revalidatePath("/settings/users"); redirect("/settings/users?success=Project%20assigned.");
}


export async function updateCategory(form: FormData) {
  const user = await requireUser();
  try {
    assertPermission(user, "manageSettings");
    const id = val(form,"id"), name = val(form,"name"), parentId = val(form,"parentId"), active = val(form,"active") === "on";
    if (name.length < 2 || name.length > 80) throw new Error("Category name must be 2–80 characters.");
    const current = await db.expenseCategory.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!current) throw new Error("Category not found.");
    if (parentId && parentId !== current.parentId && !(await db.expenseCategory.findFirst({ where: { id: parentId, organizationId: user.organizationId, parentId: null, active: true } }))) throw new Error("Parent category not found.");
    if (active && parentId && !(await db.expenseCategory.findFirst({ where: { id: parentId, organizationId: user.organizationId, active: true } }))) throw new Error("Activate the parent category first.");
    if (parentId === id) throw new Error("Category cannot be its own parent.");
    if (parentId && await db.expenseCategory.count({ where: { organizationId: user.organizationId, parentId: id } })) throw new Error("Move child categories before changing this parent.");
    if (!active && await db.expenseCategory.count({ where: { organizationId: user.organizationId, parentId: id, active: true } })) throw new Error("Deactivate child categories first.");
    if (await db.expenseCategory.findFirst({ where: { organizationId: user.organizationId, name, parentId: optional(parentId), id: { not: id } } })) throw new Error("Category already exists.");
    await db.$transaction(async tx => {
      await tx.expenseCategory.update({ where: { id }, data: { name, parentId: optional(parentId), active } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ExpenseCategory", entityId: id, action: "UPDATE", before: { name: current.name, parentId: current.parentId, active: current.active }, after: { name, parentId: optional(parentId), active } } });
    });
  } catch (error) { goError("/settings/categories", error); }
  revalidatePath("/settings/categories"); redirect("/settings/categories?success=Category%20updated.");
}
