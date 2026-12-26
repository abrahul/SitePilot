import Link from "next/link";
import { Prisma, type ExpensePaymentStatus, type ExpenseStatus } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere } from "@/lib/permissions";
import { PageHead, Flash, Empty, Stat } from "@/components/ui";
import { ExpenseForm } from "@/components/expense-form";
import { money, day } from "@/lib/format";
import { indiaTodayISO, indianDate } from "@/lib/site-utils";

type Query = { error?: string; success?: string; projectId?: string; vendorId?: string; categoryId?: string; status?: string; paymentStatus?: string; from?: string; to?: string; q?: string; page?: string };
const approvalStates: ExpenseStatus[] = ["DRAFT","PENDING_APPROVAL","APPROVED","VOID"];
const paymentStates: ExpensePaymentStatus[] = ["UNPAID","PARTIALLY_PAID","PAID","CANCELLED"];
const validDate = (value?: string) => value && z.iso.date().safeParse(value).success ? value : undefined;
export default async function Expenses({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireUser(); const query = await searchParams;
  if (user.role === "VIEWER") return <Empty text="Expenses are available to site and finance staff."/>;
  const projects = await db.project.findMany({ where: projectWhere(user), select: { id: true, name: true, stages: { select: { id: true, stage: { select: { name: true, sortOrder: true } } } } }, orderBy: { name: "asc" } });
  const ids = projects.map(p=>p.id); const selectedProjectId = ids.includes(query.projectId ?? "") ? query.projectId : undefined;
  const [vendors, categories, accounts] = await Promise.all([
    db.vendor.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true, active: true }, orderBy: { name: "asc" } }),
    db.expenseCategory.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true, active: true, parentId: true, parent: { select: { name: true, active: true } } }, orderBy: { name: "asc" } }),
    db.financialAccount.findMany({ where: { organizationId: user.organizationId, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const selectedVendorId = vendors.some(v=>v.id===query.vendorId) ? query.vendorId : undefined;
  const selectedCategoryId = categories.some(c=>c.id===query.categoryId) ? query.categoryId : undefined;
  const categoryIds = selectedCategoryId ? [selectedCategoryId, ...categories.filter(c=>c.parentId===selectedCategoryId).map(c=>c.id)] : undefined;
  const status = approvalStates.includes(query.status as ExpenseStatus) ? query.status as ExpenseStatus : undefined;
  const paymentStatus = paymentStates.includes(query.paymentStatus as ExpensePaymentStatus) ? query.paymentStatus as ExpensePaymentStatus : undefined;
  const from = validDate(query.from), to = validDate(query.to), search = query.q?.trim().slice(0,100) || undefined;
  const where: Prisma.ExpenseWhereInput = { organizationId: user.organizationId, projectId: selectedProjectId ?? { in: ids }, ...(status ? { status } : paymentStatus === "CANCELLED" ? {} : { status: { not: "VOID" } }), ...(selectedVendorId ? { vendorId: selectedVendorId } : {}), ...(categoryIds ? { categoryId: { in: categoryIds } } : {}), ...(paymentStatus ? { paymentStatus } : {}), ...(from || to ? { date: { ...(from ? { gte: indianDate(from) } : {}), ...(to ? { lte: indianDate(to) } : {}) } } : {}), ...(search ? { OR: [{ number: { contains: search, mode: "insensitive" } }, { description: { contains: search, mode: "insensitive" } }, { payeeName: { contains: search, mode: "insensitive" } }, { invoiceNumber: { contains: search, mode: "insensitive" } }, { vendor: { name: { contains: search, mode: "insensitive" } } }] } : {}) };
  const page = Math.max(1, Math.min(1000, Number.parseInt(query.page ?? "1", 10) || 1)); const pageSize = 25;
  const [expenses, count, totals] = await Promise.all([
    db.expense.findMany({ where, include: { project: { select: { name: true } }, category: { select: { name: true, parent: { select: { name: true } } } }, vendor: { select: { name: true } }, _count: { select: { attachments: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (page-1)*pageSize, take: pageSize }),
    db.expense.count({ where }),
    db.expense.aggregate({ where, _sum: { amount: true, taxAmount: true } }),
  ]);
  const pageUrl = (next: number) => { const params = new URLSearchParams(); for (const key of ["projectId","vendorId","categoryId","status","paymentStatus","from","to","q"] as const) if (query[key]) params.set(key, query[key]!); params.set("page", String(next)); return `/expenses?${params}`; };
  return <><PageHead eyebrow="Project costs" title="Expenses" description="Bills and site costs, separate from cash movements."/><Flash error={query.error} success={query.success}/>
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6"><Stat label="Filtered cost" value={money(totals._sum.amount ?? 0)}/><Stat label="Tax included" value={money(totals._sum.taxAmount ?? 0)}/><Stat label="Entries" value={count}/></div>
    <ExpenseForm projects={projects.map(p=>({id:p.id,name:p.name,stages:p.stages.sort((a,b)=>a.stage.sortOrder-b.stage.sortOrder).map(s=>({id:s.id,name:s.stage.name}))}))} vendors={vendors.filter(v=>v.active)} categories={categories.filter(c=>c.active && c.parentId && c.parent?.active).map(c=>({id:c.id,name:c.name,parentName:c.parent?.name ?? null}))} accounts={accounts} initialProjectId={selectedProjectId} today={indiaTodayISO()} open={Boolean(query.error)}/>
    <form className="card p-4 mb-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3"><label className="field">Search<input name="q" type="search" defaultValue={search ?? ""} placeholder="Number, payee, invoice..."/></label><label className="field">Project<select name="projectId" defaultValue={selectedProjectId ?? ""}><option value="">All accessible sites</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">Vendor<select name="vendorId" defaultValue={selectedVendorId ?? ""}><option value="">All vendors</option>{vendors.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><label className="field">Category<select name="categoryId" defaultValue={selectedCategoryId ?? ""}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.parent?`${c.parent.name} / `:""}{c.name}</option>)}</select></label><label className="field">Approval<select name="status" defaultValue={status ?? ""}><option value="">All active</option>{approvalStates.map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label><label className="field">Payment<select name="paymentStatus" defaultValue={paymentStatus ?? ""}><option value="">Any status</option>{paymentStates.map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label><label className="field">From<input name="from" type="date" defaultValue={from ?? ""}/></label><label className="field">To<input name="to" type="date" defaultValue={to ?? ""}/></label><div className="sm:col-span-2 lg:col-span-4 flex gap-3"><button className="btn btn-secondary" type="submit">Apply filters</button><Link href="/expenses" className="btn btn-secondary">Clear</Link></div></form>
    {expenses.length?<div className="card overflow-x-auto"><table className="data-table"><thead><tr><th>Date / number</th><th>Expense</th><th>Site</th><th>Vendor / payee</th><th>Status</th><th>Amount</th></tr></thead><tbody>{expenses.map(e=><tr key={e.id}><td>{day(e.date)}<div className="text-xs text-[#718173]">{e.number}</div></td><td><Link href={`/expenses/${e.id}`} className="font-semibold text-[#2d6749] hover:underline">{e.description}</Link><div className="text-xs text-[#718173]">{e.category.parent ? `${e.category.parent.name} / ` : ""}{e.category.name} · {e._count.attachments} bills</div></td><td>{e.project.name}</td><td>{e.vendor?.name ?? e.payeeName ?? "—"}</td><td><div className="font-semibold">{e.paymentStatus.replaceAll("_"," ")}</div><div className="text-xs text-[#718173]">{e.status.replaceAll("_"," ")}</div></td><td className="font-semibold">{money(e.amount)}</td></tr>)}</tbody></table></div>:<Empty text="No expenses match these filters."/>}
    {count>pageSize && <div className="flex items-center justify-between mt-4 text-sm"><span>Page {page} of {Math.ceil(count/pageSize)}</span><div className="flex gap-2">{page>1 && <Link href={pageUrl(page-1)} className="btn btn-secondary">Previous</Link>}{page*pageSize<count && <Link href={pageUrl(page+1)} className="btn btn-secondary">Next</Link>}</div></div>}
  </>;
}
