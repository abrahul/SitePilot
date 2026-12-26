import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import { siteContext, SiteNav } from "@/components/site-nav";
import { PageHead, Flash, Empty } from "@/components/ui";
import { saveDailyReport } from "@/lib/site-actions";
import { day, money } from "@/lib/format";
import { indianDate, selectedSiteDate } from "@/lib/site-utils";

export default async function Reports({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; success?: string; date?: string }> }) {
  const { id } = await params; const { user, project } = await siteContext(id); const query = await searchParams;
  const selected = selectedSiteDate(query.date);
  const report = await db.dailySiteReport.findUnique({ where: { projectId_date: { projectId: id, date: indianDate(selected) } } });
  const reports = await db.dailySiteReport.findMany({ where: { organizationId: user.organizationId, projectId: id }, include: { supervisor: { select: { name: true } }, photos: { select: { id: true, caption: true }, orderBy: { createdAt: "desc" }, take: 3 }, _count: { select: { photos: true } } }, orderBy: { date: "desc" }, take: 30 });
  const dates = reports.map(r=>r.date); const start = dates.length ? dates[dates.length-1] : indianDate(selected);
  const [attendance, expenses] = await Promise.all([
    db.attendance.findMany({ where: { organizationId: user.organizationId, projectId: id, date: { gte: start } }, select: { date: true, status: true, costAmount: true, worker: { select: { employmentType: true } } } }),
    db.expense.groupBy({ by: ["date"], where: { organizationId: user.organizationId, projectId: id, date: { gte: start }, status: { not: "VOID" } }, _count: { id: true } }),
  ]);
  const key=(date:Date)=>date.toISOString().slice(0,10); const att=new Map<string,{present:number;contractors:number;cost:number}>();
  for (const row of attendance) { const k=key(row.date), item=att.get(k) ?? {present:0,contractors:0,cost:0}; if (row.status!=="ABSENT") { item.present++; if (row.worker.employmentType==="CONTRACTOR_WORKER") item.contractors++; } item.cost+=Number(row.costAmount); att.set(k,item); }
  const exp=new Map(expenses.map(e=>[key(e.date),e]));
  const edit=["OWNER","PROJECT_MANAGER","SITE_SUPERVISOR"].includes(user.role);
  const fields=[ ["workCompleted","Work completed today",true],["ongoingWork","Ongoing work",false],["problems","Problems / delays",false],["materialsReceived","Materials received",false],["materialsRequired","Materials required",false],["equipmentUsed","Equipment used",false],["visitors","Visitors / inspections",false],["safetyIssues","Safety issues",false],["tomorrowPlan","Tomorrow's plan",false],["notes","Other notes",false] ] as const;
  return <><PageHead eyebrow={project.code} title="Daily site reports" description={`${project.name} · One report per day`}/><SiteNav id={id}/><Flash error={query.error} success={query.success}/>
    <form className="mb-4 flex gap-3 items-end"><label className="field">Report date<input type="date" name="date" defaultValue={selected}/></label><button className="btn btn-secondary" type="submit">Open date</button></form>
    {edit && <details className="card p-5 mb-7" open><summary className="font-semibold cursor-pointer text-[#24513b]">{report?"Edit report":"+ New report"} · {selected}</summary><form action={saveDailyReport} className="grid md:grid-cols-2 gap-4 mt-5"><input type="hidden" name="projectId" value={id}/><input type="hidden" name="date" value={selected}/><label className="field md:col-span-2">Weather<input name="weather" defaultValue={report?.weather ?? ""} maxLength={80} placeholder="Clear / Rainy"/></label>{fields.map(([name,label,required])=><label key={name} className="field md:col-span-2">{label}<textarea name={name} defaultValue={report?.[name] ?? ""} rows={name==="workCompleted"?3:2} required={required}/></label>)}<div className="md:col-span-2"><button className="btn" type="submit">Save report</button></div></form></details>}
    <h2 className="text-xl font-semibold mb-3">Recent reports</h2>{reports.length?<div className="grid gap-3">{reports.map(r=><article key={r.id} className="card p-5"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{day(r.date)}</h3><span className="text-xs text-[#738578]">{r.supervisor.name}</span></div><p className="mt-2 whitespace-pre-wrap">{r.workCompleted}</p>{r.problems && <p className="text-sm text-amber-800 mt-2">Issue: {r.problems}</p>}<div className="text-xs text-[#718173] mt-3 flex flex-wrap gap-4"><span>{att.get(key(r.date))?.present ?? 0} workers present ({att.get(key(r.date))?.contractors ?? 0} contractor) · {money(att.get(key(r.date))?.cost ?? 0)} direct labour</span><span>{exp.get(key(r.date))?._count.id ?? 0} expenses</span><span>{r._count.photos} photos</span></div>{r.photos.length>0 && <div className="flex gap-2 mt-3">{r.photos.map(photo=><Link key={photo.id} href={`/api/site-photos/${photo.id}`}><Image unoptimized src={`/api/site-photos/${photo.id}`} width={120} height={90} alt={photo.caption || "Site photo"} className="w-24 h-20 object-cover rounded-lg"/></Link>)}</div>}<div className="flex flex-wrap gap-3 mt-3 text-sm font-semibold text-[#2d6749]"><Link href={`/projects/${id}/daily-reports?date=${key(r.date)}`}>Open report</Link><Link href={`/projects/${id}/labour?date=${key(r.date)}`}>Attendance</Link><Link href={`/projects/${id}/photos?date=${key(r.date)}`}>Photos</Link></div></article>)}</div>:<Empty text="No daily reports yet."/>}
  </>;
}
