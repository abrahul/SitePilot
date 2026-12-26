import { PrismaClient, Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { INDIA_STAGES, overallProgress } from "../src/lib/site-utils";
const db = new PrismaClient();
const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!email || !password || password.length < 12) throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12+ characters) before seeding.");

const topCategories = ["Materials", "Labour", "Subcontractor", "Equipment", "Transport", "Site overhead", "Other"];
const subcategories: Record<string, string[]> = {
  Materials: ["Cement", "Steel", "Sand", "M-Sand", "P-Sand", "Aggregate", "Bricks", "Blocks", "Concrete", "Timber", "Plywood", "Tiles", "Granite", "Paint", "Electrical", "Plumbing", "Sanitary", "Doors", "Windows", "Roofing", "Waterproofing", "Hardware", "Glass", "Other material"],
  Labour: ["Mason", "Helper", "Carpenter", "Electrician", "Plumber", "Painter", "Tile worker", "Steel worker", "Machine operator", "General labour"],
  Subcontractor: ["Electrical contract", "Plumbing contract", "Painting contract", "Flooring contract", "Roofing", "Waterproofing", "Fabrication", "Aluminium", "Glass", "Landscaping", "Other contract"],
  Equipment: ["Excavator", "JCB", "Concrete mixer", "Vibrator", "Scaffolding", "Rental equipment", "Tools"],
  Transport: ["Material transport", "Vehicle hire", "Fuel", "Loading/unloading"],
  "Site overhead": ["Electricity", "Water", "Temporary structure", "Site office", "Security", "Cleaning", "Food/refreshment", "Phone/internet", "Miscellaneous"],
  Other: ["Other expense"],
};
const amount = (n: string) => new Prisma.Decimal(n);
async function main() {
  let org = await db.organization.findFirst({ where: { name: "Kooraveettil Builders" } });
  if (!org) org = await db.organization.create({ data: { name: "Kooraveettil Builders" } });
  const owner = await db.user.upsert({ where: { email: email! }, update: {}, create: { organizationId: org.id, name: "Owner", email: email!, passwordHash: await hash(password!, 12), role: "OWNER" } });
  if (owner.organizationId !== org.id) throw new Error("Seed email belongs to another organization.");
  const catIds: Record<string,string> = {};
  for (const name of topCategories) {
    let category = await db.expenseCategory.findFirst({ where: { organizationId: org.id, name, parentId: null } });
    if (!category) category = await db.expenseCategory.create({ data: { organizationId: org.id, name } });
    catIds[name] = category.id;
    for (const child of subcategories[name] ?? []) {
      let sub = await db.expenseCategory.findFirst({ where: { organizationId: org.id, name: child, parentId: category.id } });
      if (!sub) sub = await db.expenseCategory.create({ data: { organizationId: org.id, name: child, parentId: category.id } });
      catIds[child] = sub.id;
    }
  }
  const clients = [
    { name: "Anand Menon", phone: "+91 98470 21034", address: "Kowdiar, Thiruvananthapuram" },
    { name: "Priya Nair", phone: "+91 98471 65520", address: "Kakkanad, Ernakulam" },
    { name: "Malabar Retail LLP", phone: "+91 98460 33440", address: "Civil Station, Kozhikode" },
  ];
  const clientIds: Record<string,string> = {};
  for (const item of clients) { let c = await db.client.findFirst({ where: { organizationId: org.id, name: item.name } }); if (!c) c = await db.client.create({ data: { organizationId: org.id, ...item } }); clientIds[item.name] = c.id; }
  const vendors = [
    { name: "ABC Traders", type: "SUPPLIER" as const, phone: "+91 94470 31122" },
    { name: "Kerala Steel House", type: "SUPPLIER" as const, phone: "+91 94471 29901" },
    { name: "Sree Ganesh Labour", type: "LABOUR_CONTRACTOR" as const, phone: "+91 94472 11083" },
    { name: "Metro Transport", type: "TRANSPORTER" as const, phone: "+91 94473 56012" },
  ];
  const vendorIds: Record<string,string> = {};
  for (const item of vendors) { let v = await db.vendor.findFirst({ where: { organizationId: org.id, name: item.name } }); if (!v) v = await db.vendor.create({ data: { organizationId: org.id, ...item } }); vendorIds[item.name] = v.id; }
  const projects = [
    { code: "ANR-001", name: "Anand Residence", clientId: clientIds["Anand Menon"], district: "Thiruvananthapuram", address: "Kowdiar, Thiruvananthapuram", contractValue: amount("5200000"), estimatedCost: amount("4300000"), builtUpArea: amount("2450"), status: "IN_PROGRESS" as const, completionPercent: 38, currentStage: "Ground Floor Structure" },
    { code: "GRV-002", name: "Green Villa", clientId: clientIds["Priya Nair"], district: "Ernakulam", address: "Kakkanad, Ernakulam", contractValue: amount("4600000"), estimatedCost: amount("3800000"), status: "PLANNING" as const, completionPercent: 0 },
    { code: "MRC-003", name: "Malabar Retail Centre", clientId: clientIds["Malabar Retail LLP"], district: "Kozhikode", address: "Civil Station Road, Kozhikode", contractValue: amount("12000000"), estimatedCost: amount("9900000"), status: "ON_HOLD" as const, completionPercent: 62, currentStage: "Electrical rough-in" },
  ];
  const projectIds: Record<string,string> = {};
  for (const item of projects) { const p = await db.project.upsert({ where: { organizationId_code: { organizationId: org.id, code: item.code } }, update: {}, create: { organizationId: org.id, ...item } }); projectIds[item.code] = p.id; }
  const stageRecords = [];
  for (const [index, name] of INDIA_STAGES.entries()) stageRecords.push(await db.constructionStage.upsert({ where: { organizationId_name: { organizationId: org.id, name } }, update: {}, create: { organizationId: org.id, name, sortOrder: (index + 1) * 10 } }));
  for (const project of projects) {
    const projectId = projectIds[project.code];
    for (const [index, stage] of stageRecords.entries()) {
      const target = project.code === "ANR-001" ? (index < 10 ? 100 : index === 10 ? 64 : 0) : project.code === "MRC-003" ? (index < 17 ? 100 : index === 17 ? 36 : 0) : 0;
      await db.projectStage.upsert({ where: { projectId_stageId: { projectId, stageId: stage.id } }, update: {}, create: { organizationId: org.id, projectId, stageId: stage.id, completionPercent: target, status: target === 100 ? "COMPLETED" : target > 0 ? "IN_PROGRESS" : "NOT_STARTED" } });
    }
    const all = await db.projectStage.findMany({ where: { projectId }, include: { stage: true } });
    all.sort((a,b) => a.stage.sortOrder - b.stage.sortOrder);
    await db.project.update({ where: { id: projectId }, data: { completionPercent: overallProgress(all.map(item => item.completionPercent)), currentStage: all.find(item => item.completionPercent < 100)?.stage.name ?? null } });
  }
  const demoWorkers = [
    { name: "Ravi Kumar", skill: "Mason", employmentType: "DIRECT_WORKER" as const, dailyWage: amount("1200") },
    { name: "Binu Raj", skill: "Helper", employmentType: "DAILY_WAGE" as const, dailyWage: amount("850") },
    { name: "Shameer Ali", skill: "Electrician", employmentType: "CONTRACTOR_WORKER" as const, dailyWage: amount("1100") },
  ];
  const demoDate = new Date("2026-12-20T12:00:00+05:30");
  for (const item of demoWorkers) {
    let worker = await db.worker.findFirst({ where: { organizationId: org.id, name: item.name } });
    if (!worker) worker = await db.worker.create({ data: { organizationId: org.id, ...item } });
    await db.workerAssignment.upsert({ where: { projectId_workerId: { projectId: projectIds["ANR-001"], workerId: worker.id } }, update: {}, create: { organizationId: org.id, projectId: projectIds["ANR-001"], workerId: worker.id } });
    const cost = item.employmentType === "CONTRACTOR_WORKER" ? amount("0") : item.dailyWage;
    await db.attendance.upsert({ where: { projectId_workerId_date: { projectId: projectIds["ANR-001"], workerId: worker.id, date: demoDate } }, update: {}, create: { organizationId: org.id, projectId: projectIds["ANR-001"], workerId: worker.id, date: demoDate, status: "PRESENT", wageSnapshot: item.dailyWage, costAmount: cost, markedById: owner.id } });
  }
  await db.dailySiteReport.upsert({ where: { projectId_date: { projectId: projectIds["ANR-001"], date: demoDate } }, update: {}, create: { organizationId: org.id, projectId: projectIds["ANR-001"], date: demoDate, supervisorId: owner.id, weather: "Clear", workCompleted: "Ground floor columns and shuttering progressed.", ongoingWork: "Steel fixing for beam.", materialsReceived: "Cement and TMT steel", tomorrowPlan: "Complete beam reinforcement." } });
  const account = await db.financialAccount.upsert({ where: { organizationId_name: { organizationId: org.id, name: "SBI Current Account" } }, update: {}, create: { organizationId: org.id, name: "SBI Current Account", type: "BANK", openingBalance: amount("2500000") } });
  await db.financialAccount.upsert({ where: { organizationId_name: { organizationId: org.id, name: "Office Cash" } }, update: {}, create: { organizationId: org.id, name: "Office Cash", type: "CASH", openingBalance: amount("50000") } });
  const expenses = [
    { number: "EXP-DEMO-001", description: "Cement for foundation and slab", amount: "420000", vendor: "ABC Traders", category: "Cement" },
    { number: "EXP-DEMO-002", description: "TMT steel for ground floor structure", amount: "680000", vendor: "Kerala Steel House", category: "Steel" },
    { number: "EXP-DEMO-003", description: "Masonry and shuttering labour", amount: "310000", vendor: "Sree Ganesh Labour", category: "Mason" },
    { number: "EXP-DEMO-004", description: "Aggregate and M-Sand delivery", amount: "230000", vendor: "ABC Traders", category: "M-Sand" },
  ];
  for (const item of expenses) await db.expense.upsert({ where: { organizationId_number: { organizationId: org.id, number: item.number } }, update: {}, create: { organizationId: org.id, number: item.number, projectId: projectIds["ANR-001"], vendorId: vendorIds[item.vendor], categoryId: catIds[item.category], date: new Date("2026-12-20T12:00:00+05:30"), description: item.description, amount: amount(item.amount), status: "APPROVED", createdById: owner.id, approvedById: owner.id } });
  const invoice = await db.expense.findUniqueOrThrow({ where: { organizationId_number: { organizationId: org.id, number: "EXP-DEMO-001" } } });
  if (!(await db.vendorPayment.findFirst({ where: { organizationId: org.id, expenseId: invoice.id } }))) {
    await db.$transaction(async tx => { const payment = await tx.vendorPayment.create({ data: { organizationId: org!.id, vendorId: vendorIds["ABC Traders"], expenseId: invoice.id, accountId: account.id, amount: amount("200000"), method: "BANK_TRANSFER", reference: "DEMO-PAY-001", date: new Date("2026-12-21T12:00:00+05:30") } }); await tx.accountTransaction.create({ data: { organizationId: org!.id, accountId: account.id, direction: "OUT", source: "VENDOR_PAYMENT", amount: payment.amount, date: payment.date, vendorPaymentId: payment.id } }); });
  }
  const invoicePaid = await db.vendorPayment.aggregate({ where: { organizationId: org.id, expenseId: invoice.id }, _sum: { amount: true } });
  const invoiceStatus = (invoicePaid._sum.amount ?? amount("0")).gte(invoice.amount) ? "PAID" : (invoicePaid._sum.amount ?? amount("0")).gt(0) ? "PARTIALLY_PAID" : "UNPAID";
  await db.expense.update({ where: { id: invoice.id }, data: { paymentStatus: invoiceStatus } });
  if (!(await db.clientReceipt.findFirst({ where: { organizationId: org.id, projectId: projectIds["ANR-001"], reference: "DEMO-REC-001" } }))) {
    await db.$transaction(async tx => { const receipt = await tx.clientReceipt.create({ data: { organizationId: org!.id, projectId: projectIds["ANR-001"], clientId: clientIds["Anand Menon"], accountId: account.id, amount: amount("1800000"), method: "BANK_TRANSFER", reference: "DEMO-REC-001", date: new Date("2026-12-18T12:00:00+05:30") } }); await tx.accountTransaction.create({ data: { organizationId: org!.id, accountId: account.id, direction: "IN", source: "CLIENT_RECEIPT", amount: receipt.amount, date: receipt.date, clientReceiptId: receipt.id } }); });
  }
  console.log(`Seed ready: ${org.name}, ${projects.length} projects, owner ${email}`);
}
main().finally(() => db.$disconnect());
