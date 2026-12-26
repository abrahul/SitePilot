import { sumMoney } from "@/lib/finance";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere, can } from "@/lib/permissions";
import { money, day } from "@/lib/format";
import { PageHead, Stat, Empty } from "@/components/ui";

export default async function Dashboard() {
  const user = await requireUser();
  const allProjects = await db.project.findMany({ where: projectWhere(user), include: { client: { select: { name: true } } }, orderBy: { updatedAt: "desc" } });
  const projects = allProjects.slice(0, 6);
  const ids = allProjects.map(p => p.id);
  const [cost, labour, receipts, pending, recent] = await Promise.all([
    db.expense.aggregate({ where: { organizationId: user.organizationId, projectId: { in: ids }, status: { in: ["APPROVED", "PENDING_APPROVAL"] } }, _sum: { amount: true } }),
    db.attendance.aggregate({ where: { organizationId: user.organizationId, projectId: { in: ids } }, _sum: { costAmount: true } }),
    db.clientReceipt.aggregate({ where: { organizationId: user.organizationId, projectId: { in: ids } }, _sum: { amount: true } }),
    db.expense.count({ where: { organizationId: user.organizationId, projectId: { in: ids }, status: "PENDING_APPROVAL" } }),
    db.expense.findMany({ where: { organizationId: user.organizationId, projectId: { in: ids }, status: { not: "VOID" } }, include: { project: { select: { name: true } } }, orderBy: { date: "desc" }, take: 5 }),
  ]);
  const active = allProjects.filter(p => p.status === "IN_PROGRESS").length;
  return <><PageHead eyebrow="Company overview" title={`Good day, ${user.name.split(" ")[0]}`} description="Sites and spending at a glance." action={can(user,"createExpense") ? <Link className="btn" href="/expenses#new">+ Add expense</Link> : undefined}/>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-5 mb-9"><Stat label="Active projects" value={active} href="/projects"/>{can(user,"manageFinance") && <Stat label="Project value" value={money(sumMoney(allProjects.map(p=>p.contractValue)))} href="/projects"/>}{user.role !== "VIEWER" && <Stat label="Cost recorded" value={money(sumMoney([cost._sum.amount ?? 0,labour._sum.costAmount ?? 0]))} detail="Expenses + direct labour" href="/expenses"/>}{can(user,"manageFinance") && <Stat label="Client receipts" value={money(receipts._sum.amount ?? 0)} detail="Cash received" href="/clients/receipts"/>}</div>
    <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6"><section><div className="flex justify-between items-end mb-4"><h2 className="text-xl font-semibold">Projects</h2><Link href="/projects" className="text-sm font-bold text-[#2b6749]">View all →</Link></div>{projects.length ? <div className="space-y-3">{projects.map(p=><Link key={p.id} href={`/projects/${p.id}`} className="card p-5 flex items-center justify-between gap-4 hover:border-[#91b19a]"><div><div className="font-semibold">{p.name}</div><div className="text-sm text-[#78887c] mt-1">{p.client.name} · {p.district || "Location pending"}</div></div><div className="text-right"><div className="text-xs uppercase tracking-wide text-[#5a8b69] font-bold">{p.status.replaceAll("_"," ")}</div><div className="text-sm mt-1">{p.completionPercent}% complete</div></div></Link>)}</div> : <Empty text="No projects yet. Create a client, then add your first project." action={can(user,"manageProjects") ? <Link href="/projects" className="btn">Add project</Link>:undefined}/> }</section>
    {user.role !== "VIEWER" && <section><h2 className="text-xl font-semibold mb-4">Recent spending</h2><div className="card p-2">{recent.length ? recent.map(e=><div key={e.id} className="flex justify-between gap-3 px-4 py-4 border-b last:border-0 border-[#edf0ea]"><div><div className="font-medium text-sm">{e.description}</div><div className="text-xs text-[#89968b] mt-1">{e.project.name} · {day(e.date)}</div></div><div className="font-semibold whitespace-nowrap">{money(e.amount)}</div></div>) : <div className="p-6 text-sm text-[#738277]">No expenses recorded yet.</div>}</div>{pending > 0 && <p className="mt-4 rounded-xl p-4 bg-amber-50 text-amber-800 text-sm">{pending} expense{pending===1?"":"s"} awaiting approval.</p>}</section>}</div>
  </>;
}



