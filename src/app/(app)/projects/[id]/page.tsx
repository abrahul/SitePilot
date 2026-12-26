import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere, can } from "@/lib/permissions";
import { money, day } from "@/lib/format";
import { PageHead, Stat, Empty } from "@/components/ui";
import { SiteNav } from "@/components/site-nav";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(); const { id } = await params;
  const project = await db.project.findFirst({ where: { ...projectWhere(user), id }, include: { client: true } });
  if (!project) notFound();
  const [expenses, receipts, recent, labour] = await Promise.all([
    db.expense.aggregate({ where: { organizationId: user.organizationId, projectId: id, status: { in: ["APPROVED", "PENDING_APPROVAL"] } }, _sum: { amount: true } }),
    db.clientReceipt.aggregate({ where: { organizationId: user.organizationId, projectId: id }, _sum: { amount: true } }),
    db.expense.findMany({ where: { organizationId: user.organizationId, projectId: id, status: { not: "VOID" } }, include: { category: true, vendor: true }, orderBy: { date: "desc" }, take: 10 }),
    db.attendance.aggregate({ where: { organizationId: user.organizationId, projectId: id }, _sum: { costAmount: true } }),
  ]);
  const actual = (expenses._sum.amount ?? project.estimatedCost.mul(0)).plus(labour._sum.costAmount ?? 0), received = receipts._sum.amount ?? 0;
  return <><div className="mb-5"><Link href="/projects" className="text-sm text-[#387653] font-semibold">← All projects</Link></div><PageHead eyebrow={`${project.code} · ${project.status.replaceAll("_"," ")}`} title={project.name} description={`${project.client.name} · ${project.district || "Location pending"}`} action={can(user,"createExpense")?<Link className="btn" href={`/expenses?projectId=${id}#new`}>+ Expense</Link>:undefined}/>
    <SiteNav id={id}/>
    <div className="card p-6 mb-6"><div className="flex justify-between gap-4"><div><div className="eyebrow">Site progress</div><div className="text-lg font-semibold mt-2">{project.currentStage || "Stage not set"}</div></div><div className="text-3xl font-semibold">{project.completionPercent}%</div></div><div className="w-full h-2 rounded-full bg-[#e5ede6] mt-5"><div className="h-2 rounded-full bg-[#4a8d61]" style={{width:`${project.completionPercent}%`}}/></div>{project.expectedEndDate && <p className="text-sm text-[#718173] mt-4">Expected completion: {day(project.expectedEndDate)}</p>}</div>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-5 mb-7">{can(user,"manageFinance") && <Stat label="Contract value" value={money(project.contractValue)}/>}{can(user,"manageFinance") && <Stat label="Client received" value={money(received)} detail="Cash inflow"/>}{(user.role === "OWNER" || user.role === "PROJECT_MANAGER") && <Stat label="Estimated cost" value={money(project.estimatedCost)}/>}{user.role !== "VIEWER" && <Stat label="Actual cost" value={money(actual)} detail="Expenses + direct attendance cost" href={`/expenses?projectId=${id}`}/>}</div>
    {can(user,"viewProfit") && <div className="card p-5 mb-7 flex flex-wrap justify-between gap-5"><div><div className="text-sm text-[#617968]">Expected profit at original budget</div><div className="text-2xl font-semibold mt-1">{money(project.contractValue.minus(project.estimatedCost))}</div></div><div><div className="text-sm text-[#617968]">Budget left</div><div className="text-2xl font-semibold mt-1">{money(project.estimatedCost.minus(actual))}</div></div><div><div className="text-sm text-[#617968]">Uncollected contract balance</div><div className="text-2xl font-semibold mt-1">{money(project.contractValue.minus(received))}</div></div></div>}
    {user.role !== "VIEWER" && <><div className="flex justify-between gap-3 items-end mb-4"><h2 className="text-xl font-semibold">Recent site expenses</h2><Link href={`/projects/${id}/expenses`} className="text-sm font-semibold text-[#2d6749]">Cost dashboard →</Link></div>{recent.length ? <div className="card overflow-hidden"><table className="data-table"><thead><tr><th>Date</th><th>Expense</th><th>Category</th><th>Vendor</th><th>Amount</th></tr></thead><tbody>{recent.map(e=><tr key={e.id}><td>{day(e.date)}</td><td><div className="font-semibold"><Link href={`/expenses/${e.id}`}>{e.description}</Link></div><div className="text-xs text-[#88988a]">{e.number}</div></td><td>{e.category.name}</td><td>{e.vendor?.name ?? e.payeeName ?? "—"}</td><td className="font-semibold">{money(e.amount)}</td></tr>)}</tbody></table></div> : <Empty text="No expenses recorded for this project yet." action={can(user,"createExpense")?<Link href={`/expenses?projectId=${id}#new`} className="btn">Add first expense</Link>:undefined}/>}</>}
  </>;
}


