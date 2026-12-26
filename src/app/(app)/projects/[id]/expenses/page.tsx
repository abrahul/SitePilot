import Link from "next/link";
import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { siteContext, SiteNav } from "@/components/site-nav";
import { PageHead, Stat, Empty } from "@/components/ui";
import { money, day } from "@/lib/format";
import { sumMoney } from "@/lib/finance";

export default async function ProjectExpenses({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { user, project } = await siteContext(id);
  if (user.role === "VIEWER") notFound();
  const scope = { organizationId: user.organizationId, projectId: id, status: { in: ["APPROVED", "PENDING_APPROVAL"] as ("APPROVED" | "PENDING_APPROVAL")[] } };
  const [full, expenseTotal, taxTotal, labour, vendorPaid, directPaid, categoryGroups, stageGroups, vendorGroups, recent, categories, stages, vendors] = await Promise.all([
    db.project.findUniqueOrThrow({ where: { id }, select: { estimatedCost: true } }),
    db.expense.aggregate({ where: scope, _sum: { amount: true } }),
    db.expense.aggregate({ where: scope, _sum: { taxAmount: true } }),
    db.attendance.aggregate({ where: { organizationId: user.organizationId, projectId: id }, _sum: { costAmount: true } }),
    db.vendorPayment.aggregate({ where: { organizationId: user.organizationId, expense: { projectId: id } }, _sum: { amount: true } }),
    db.directExpensePayment.aggregate({ where: { organizationId: user.organizationId, expense: { projectId: id } }, _sum: { amount: true } }),
    db.expense.groupBy({ by: ["categoryId"], where: scope, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } } }),
    db.expense.groupBy({ by: ["projectStageId"], where: scope, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } } }),
    db.expense.groupBy({ by: ["vendorId"], where: { ...scope, vendorId: { not: null } }, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } }, take: 10 }),
    db.expense.findMany({ where: scope, select: { id: true, number: true, description: true, amount: true, date: true, paymentStatus: true }, orderBy: { date: "desc" }, take: 10 }),
    db.expenseCategory.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true, parent: { select: { name: true } } } }),
    db.projectStage.findMany({ where: { organizationId: user.organizationId, projectId: id }, select: { id: true, stage: { select: { name: true } }, estimatedBudget: true } }),
    db.vendor.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true } }),
  ]);
  const expenseCost = expenseTotal._sum.amount ?? new Prisma.Decimal(0), labourCost = labour._sum.costAmount ?? new Prisma.Decimal(0), actual = expenseCost.plus(labourCost);
  const paid = sumMoney([vendorPaid._sum.amount ?? 0, directPaid._sum.amount ?? 0]);
  const categoryName = new Map(categories.map(c=>[c.id, c.parent ? `${c.parent.name} / ${c.name}` : c.name]));
  const stageName = new Map(stages.map(s=>[s.id,s.stage.name])); const vendorName = new Map(vendors.map(v=>[v.id,v.name]));
  return <><PageHead eyebrow={project.code} title="Project costs" description={`${project.name} · Expenses and direct labour`} action={<Link href={`/expenses?projectId=${id}#new`} className="btn">+ Expense</Link>}/><SiteNav id={id}/>
    <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 mb-6"><Stat label="Budget" value={money(full.estimatedCost)}/><Stat label="Actual cost" value={money(actual)} detail="Expenses + direct labour"/><Stat label="Budget remaining" value={money(full.estimatedCost.minus(actual))}/><Stat label="Expense invoices" value={money(expenseCost)}/><Stat label="Direct labour" value={money(labourCost)}/><Stat label="Cash paid" value={money(paid)} detail="Payments, not extra cost"/></div>
    <div className="grid lg:grid-cols-2 gap-5 mb-6"><section className="card p-5"><h2 className="font-semibold text-lg mb-3">By category</h2>{categoryGroups.length?<div className="divide-y">{categoryGroups.map(row=><div key={row.categoryId} className="py-3 flex justify-between gap-3 text-sm"><span>{categoryName.get(row.categoryId) ?? "Unknown"}</span><strong>{money(row._sum.amount ?? 0)}</strong></div>)}</div>:<Empty text="No expenses yet."/>}</section><section className="card p-5"><h2 className="font-semibold text-lg mb-3">By stage</h2>{stageGroups.length?<div className="divide-y">{stageGroups.map(row=><div key={row.projectStageId ?? "none"} className="py-3 flex justify-between gap-3 text-sm"><span>{row.projectStageId ? stageName.get(row.projectStageId) ?? "Unknown" : "Unassigned"}</span><strong>{money(row._sum.amount ?? 0)}</strong></div>)}</div>:<Empty text="No stage costs yet."/>}</section></div>
    <div className="grid lg:grid-cols-2 gap-5 mb-6"><section className="card p-5"><h2 className="font-semibold text-lg mb-3">Top vendors</h2>{vendorGroups.length?<div className="divide-y">{vendorGroups.map(row=><div key={row.vendorId} className="py-3 flex justify-between gap-3 text-sm"><span>{vendorName.get(row.vendorId!) ?? "Unknown"}</span><strong>{money(row._sum.amount ?? 0)}</strong></div>)}</div>:<Empty text="No vendor invoices yet."/>}</section><section className="card p-5"><h2 className="font-semibold text-lg mb-3">Summary</h2><div className="flex justify-between py-3 text-sm"><span>Tax included in expenses</span><strong>{money(taxTotal._sum.taxAmount ?? 0)}</strong></div><div className="flex justify-between py-3 text-sm border-t"><span>Expense balance unpaid</span><strong>{money(expenseCost.minus(paid))}</strong></div><div className="flex justify-between py-3 text-sm border-t"><span>Budget used</span><strong>{full.estimatedCost.gt(0) ? Math.round(actual.div(full.estimatedCost).times(100).toNumber()) : 0}%</strong></div></section></div>
    <h2 className="text-xl font-semibold mb-3">Recent expenses</h2>{recent.length?<div className="card divide-y">{recent.map(e=><Link key={e.id} href={`/expenses/${e.id}`} className="p-4 flex justify-between gap-3 hover:bg-[#f4f8f3]"><div><div className="font-semibold">{e.description}</div><div className="text-xs text-[#718173]">{e.number} · {day(e.date)} · {e.paymentStatus.replaceAll("_"," ")}</div></div><strong>{money(e.amount)}</strong></Link>)}</div>:<Empty text="No expenses yet."/>}
  </>;
}
