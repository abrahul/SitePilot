import Link from "next/link";
import { db } from "@/lib/db";
import { siteContext } from "@/components/site-nav";
import { PageHead, Empty, Stat } from "@/components/ui";
import { money } from "@/lib/format";
import { indianDate, indiaTodayISO, selectedSiteDate } from "@/lib/site-utils";

export default async function LabourReports({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ start?: string; end?: string }> }) {
  const { id } = await params; const { user, project } = await siteContext(id); const query = await searchParams;
  const today = indiaTodayISO(); const start = selectedSiteDate(query.start ?? `${today.slice(0,7)}-01`), end = selectedSiteDate(query.end ?? today);
  const rows = await db.attendance.groupBy({ by: ["workerId", "status"], where: { organizationId: user.organizationId, projectId: id, date: { gte: indianDate(start), lte: indianDate(end) } }, _count: { id: true }, _sum: { costAmount: true } });
  const workers = await db.worker.findMany({ where: { organizationId: user.organizationId, id: { in: [...new Set(rows.map(r=>r.workerId))] } }, select: { id: true, name: true, skill: true, employmentType: true } });
  const byWorker = new Map(workers.map(w=>[w.id,{...w,days:0,half:0,absent:0,overtime:0,cost:0}]));
  for (const row of rows) { const worker = byWorker.get(row.workerId); if (!worker) continue; const count=row._count.id; if (row.status==="PRESENT") worker.days+=count; if (row.status==="HALF_DAY") worker.half+=count; if (row.status==="ABSENT") worker.absent+=count; if (row.status==="OVERTIME") worker.overtime+=count; worker.cost+=Number(row._sum.costAmount ?? 0); }
  const total = [...byWorker.values()].reduce((sum,w)=>sum+w.cost,0);
  return <><Link href={`/projects/${id}/labour`} className="text-sm font-semibold text-[#2d6749]">← Attendance</Link><div className="mt-4"><PageHead eyebrow={project.code} title="Labour report" description={`${project.name} · Weekly, monthly or custom range`}/></div><form className="card p-4 mb-5 flex flex-wrap gap-3 items-end"><label className="field">From<input name="start" type="date" defaultValue={start} required/></label><label className="field">To<input name="end" type="date" defaultValue={end} required/></label><button className="btn btn-secondary" type="submit">Show report</button></form><div className="grid grid-cols-2 gap-3 mb-5"><Stat label="Direct labour cost" value={money(total)}/><Stat label="Workers" value={byWorker.size}/></div>{rows.length?<div className="card overflow-x-auto"><table className="data-table"><thead><tr><th>Worker</th><th>Trade</th><th>Full days</th><th>Half days</th><th>Absent</th><th>Overtime</th><th>Cost</th></tr></thead><tbody>{[...byWorker.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(w=><tr key={w.id}><td className="font-semibold">{w.name}</td><td>{w.skill}</td><td>{w.days}</td><td>{w.half}</td><td>{w.absent}</td><td>{w.overtime}</td><td className="font-semibold">{money(w.cost)}</td></tr>)}</tbody></table></div>:<Empty text="No attendance in this date range."/>}<p className="text-xs text-[#718173] mt-3">Contractor and monthly staff cost is recorded by expense invoice.</p></>;
}
