import { indiaDayWindow } from "@/lib/dates";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere, can } from "@/lib/permissions";
import { money } from "@/lib/format";
import { PageHead, Stat, Empty } from "@/components/ui";

export default async function Today() {
  const user = await requireUser(); const projects = await db.project.findMany({ where: { ...projectWhere(user), status: "IN_PROGRESS" }, select: { id: true, name: true, currentStage: true } });
  const ids = projects.map(p=>p.id);
  const { start, end } = indiaDayWindow();
  const [expense, count, reports, attendance, labour] = await Promise.all([
    db.expense.aggregate({ where: { organizationId: user.organizationId, projectId: { in: ids }, date: { gte: start, lt: end }, status: { in: ["APPROVED", "PENDING_APPROVAL"] } }, _sum: { amount: true } }),
    db.expense.count({ where: { organizationId: user.organizationId, projectId: { in: ids }, date: { gte: start, lt: end }, status: { not: "VOID" } } }),
    db.dailySiteReport.findMany({ where: { organizationId: user.organizationId, projectId: { in: ids }, date: { gte: start, lt: end } }, select: { projectId: true } }),
    db.attendance.groupBy({ by: ["projectId"], where: { organizationId: user.organizationId, projectId: { in: ids }, date: { gte: start, lt: end } }, _count: { id: true } }),
    db.attendance.aggregate({ where: { organizationId: user.organizationId, projectId: { in: ids }, date: { gte: start, lt: end } }, _sum: { costAmount: true } }),
  ]);
  const reportIds = new Set(reports.map(r=>r.projectId)), attendanceMap = new Map(attendance.map(a=>[a.projectId,a._count.id]));
  return <><PageHead eyebrow="Site pulse" title="Today" description="Active sites, attendance and daily reports." action={can(user,"createExpense")?<Link href="/expenses#new" className="btn">+ Expense</Link>:undefined}/><div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8"><Stat label="Active sites" value={projects.length} href="/projects"/><Stat label="Reports filed" value={reports.length}/><Stat label="Workers marked" value={attendance.reduce((n,a)=>n+a._count.id,0)}/><Stat label="Today's cost" value={money(Number(expense._sum.amount ?? 0)+Number(labour._sum.costAmount ?? 0))} detail={`${count} expenses + direct labour`}/></div><h2 className="text-xl font-semibold mb-4">Sites in progress</h2>{projects.length?<div className="grid md:grid-cols-2 gap-4">{projects.map(p=><div key={p.id} className="card p-5"><Link href={`/projects/${p.id}`} className="font-semibold hover:underline">{p.name}</Link><div className="text-sm text-[#758678] mt-2">{p.currentStage || "Stage not set"} · {attendanceMap.get(p.id) ?? 0} workers marked · {reportIds.has(p.id)?"Report filed":"Report pending"}</div><div className="flex flex-wrap gap-3 mt-4 text-sm font-semibold text-[#2d6749]"><Link href={`/projects/${p.id}/daily-reports`}>Daily report</Link><Link href={`/projects/${p.id}/labour`}>Attendance</Link><Link href={`/projects/${p.id}/photos`}>Photos</Link></div></div>)}</div>:<Empty text="No sites marked in progress. Update project status when work begins."/>}</>;
}


