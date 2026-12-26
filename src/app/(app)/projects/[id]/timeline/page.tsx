import Link from "next/link";
import { db } from "@/lib/db";
import { siteContext, SiteNav } from "@/components/site-nav";
import { PageHead, Empty } from "@/components/ui";
import { day, money } from "@/lib/format";

type Event = { id: string; at: Date; label: string; detail: string; href: string };
export default async function Timeline({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { user, project } = await siteContext(id);
  const scope = { organizationId: user.organizationId, projectId: id };
  const [reports, attendance, expenses, photos, updates] = await Promise.all([
    db.dailySiteReport.findMany({ where: scope, orderBy: { date: "desc" }, take: 30 }),
    db.attendance.groupBy({ by: ["date"], where: scope, _count: { id: true }, _sum: { costAmount: true }, _max: { updatedAt: true }, orderBy: { date: "desc" }, take: 30 }),
    user.role === "VIEWER" ? Promise.resolve([]) : db.expense.findMany({ where: { ...scope, status: { not: "VOID" } }, orderBy: { date: "desc" }, take: 30 }),
    db.sitePhoto.findMany({ where: scope, orderBy: { createdAt: "desc" }, take: 30 }),
    db.progressUpdate.findMany({ where: scope, include: { projectStage: { include: { stage: true } } }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const iso=(date:Date)=>date.toISOString().slice(0,10);
  const events: Event[] = [
    ...reports.map(r=>({ id:`r-${r.id}`,at:r.updatedAt,label:"Daily report",detail:`${day(r.date)} · ${r.workCompleted}`,href:`/projects/${id}/daily-reports?date=${iso(r.date)}` })),
    ...attendance.map(a=>({ id:`a-${iso(a.date)}`,at:a._max.updatedAt ?? a.date,label:"Attendance",detail:`${day(a.date)} · ${a._count.id} workers · ${money(a._sum.costAmount ?? 0)} direct labour`,href:`/projects/${id}/labour?date=${iso(a.date)}` })),
    ...expenses.map(e=>({ id:`e-${e.id}`,at:e.createdAt,label:"Expense",detail:`${e.description} · ${money(e.amount)}`,href:`/expenses?projectId=${id}` })),
    ...photos.map(p=>({ id:`p-${p.id}`,at:p.createdAt,label:"Photo",detail:p.caption || "Site photo uploaded",href:`/projects/${id}/photos` })),
    ...updates.map(u=>({ id:`u-${u.id}`,at:u.createdAt,label:"Progress",detail:`${u.projectStage.stage.name}: ${u.fromPercent}% → ${u.toPercent}%${u.note?` · ${u.note}`:""}`,href:`/projects/${id}/progress` })),
  ].sort((a,b)=>b.at.getTime()-a.at.getTime()).slice(0,100);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  return <><PageHead eyebrow={project.code} title="Site timeline" description={`${project.name} · Reports, attendance, costs, photos and progress`}/><SiteNav id={id}/>{events.length?<div className="card divide-y">{events.map(event=><Link href={event.href} key={event.id} className="block p-4 hover:bg-[#f4f8f3]"><div className="flex flex-wrap justify-between gap-2"><div className="font-semibold">{event.label}</div><time className="text-xs text-[#718173]">{day(event.at)} · {time.format(event.at)}</time></div><p className="text-sm text-[#617268] mt-1 whitespace-pre-wrap line-clamp-3">{event.detail}</p></Link>)}</div>:<Empty text="No site activity yet. Start with a daily report."/>}</>;
}
