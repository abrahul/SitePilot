import Link from "next/link";
import { db } from "@/lib/db";
import { siteContext, SiteNav } from "@/components/site-nav";
import { PageHead, Flash, Empty, Stat } from "@/components/ui";
import { assignWorker, markAttendance } from "@/lib/site-actions";
import { money } from "@/lib/format";
import { indianDate, selectedSiteDate } from "@/lib/site-utils";

export default async function Labour({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; error?: string; success?: string }> }) {
  const { id } = await params; const { user, project } = await siteContext(id); const query = await searchParams;
  const selected = selectedSiteDate(query.date); const date = indianDate(selected);
  const [assignments, available, recorded, totals] = await Promise.all([
    db.workerAssignment.findMany({ where: { organizationId: user.organizationId, projectId: id, active: true, worker: { active: true } }, include: { worker: true }, orderBy: { worker: { name: "asc" } } }),
    db.worker.findMany({ where: { organizationId: user.organizationId, active: true, assignments: { none: { projectId: id, active: true } } }, orderBy: { name: "asc" } }),
    db.attendance.findMany({ where: { organizationId: user.organizationId, projectId: id, date } }),
    db.attendance.aggregate({ where: { organizationId: user.organizationId, projectId: id }, _sum: { costAmount: true }, _count: { id: true } }),
  ]);
  const old = new Map(recorded.map(row=>[row.workerId,row])); const edit=["OWNER","PROJECT_MANAGER","SITE_SUPERVISOR"].includes(user.role);
  const todayCost = recorded.reduce((sum,row)=>sum+Number(row.costAmount),0);
  return <><PageHead eyebrow={project.code} title="Labour & attendance" description={`${project.name} · Direct labour cost accrues from attendance`} action={<Link href={`/projects/${id}/labour/reports`} className="btn btn-secondary">Labour reports</Link>}/><SiteNav id={id}/><Flash error={query.error} success={query.success}/>
    <div className="grid grid-cols-2 gap-3 mb-6"><Stat label="Direct labour cost" value={money(totals._sum.costAmount ?? 0)} detail="All dates"/><Stat label="Selected date cost" value={money(todayCost)} detail={selected}/></div>
    {edit && <div className="card p-5 mb-6"><h2 className="font-semibold mb-3">Assign worker to site</h2><form action={assignWorker} className="flex flex-wrap gap-3"><input type="hidden" name="projectId" value={id}/><select name="workerId" required className="border rounded-lg p-2 flex-1 min-w-48"><option value="">Select worker</option>{available.map(w=><option key={w.id} value={w.id}>{w.name} · {w.skill}</option>)}</select><button className="btn" type="submit" disabled={!available.length}>Assign</button><Link href="/workers" className="btn btn-secondary">Worker directory</Link></form></div>}
    <form className="mb-4 flex gap-3 items-end"><label className="field">Attendance date<input type="date" name="date" defaultValue={selected}/></label><button className="btn btn-secondary" type="submit">Open date</button></form>
    {assignments.length ? <form action={markAttendance} className="card p-5"><input type="hidden" name="projectId" value={id}/><input type="hidden" name="date" value={selected}/><h2 className="font-semibold text-lg mb-3">{selected} · {assignments.length} workers</h2><div className="grid gap-3">{assignments.map(a=><div key={a.id} className="border-t pt-3 flex flex-wrap gap-3 items-center justify-between"><div><div className="font-semibold">{a.worker.name}</div><div className="text-xs text-[#718173]">{a.worker.skill} · {a.worker.employmentType.replaceAll("_"," ")} · {money(a.worker.dailyWage)}/day</div></div><label className="field w-28">Wage override (INR)<input name={`wage_${a.workerId}`} type="number" min="0" step="0.01" defaultValue={old.get(a.workerId)?.wageSnapshot.toString() ?? a.worker.dailyWage.toString()} disabled={!edit} required/></label><select name={`status_${a.workerId}`} defaultValue={old.get(a.workerId)?.status ?? "PRESENT"} disabled={!edit} aria-label={`Attendance for ${a.worker.name}`} className="border rounded-lg p-2"><option value="PRESENT">Present</option><option value="HALF_DAY">Half day</option><option value="ABSENT">Absent</option><option value="OVERTIME">Overtime (1.5×)</option></select></div>)}</div>{edit && <div className="mt-5"><button className="btn" type="submit">Save attendance</button><p className="text-xs text-[#718173] mt-2">Defaults to present. Adjust exceptions before saving. Contractor and monthly staff add ₹0 here to avoid duplicate invoice cost.</p></div>}</form>:<Empty text="No workers assigned to this site. Assign from the worker directory above."/>}
  </>;
}
