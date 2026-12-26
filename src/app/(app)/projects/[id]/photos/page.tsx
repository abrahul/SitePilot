import Image from "next/image";
import { db } from "@/lib/db";
import { siteContext, SiteNav } from "@/components/site-nav";
import { PageHead, Flash, Empty } from "@/components/ui";
import { uploadSitePhoto } from "@/lib/site-actions";
import { day } from "@/lib/format";
import { indianDate, selectedSiteDate } from "@/lib/site-utils";

export default async function Photos({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; error?: string; success?: string }> }) {
  const { id } = await params; const { user, project } = await siteContext(id); const query = await searchParams;
  const selected = selectedSiteDate(query.date);
  const [photos, stages] = await Promise.all([
    db.sitePhoto.findMany({ where: { organizationId: user.organizationId, projectId: id, ...(query.date ? { siteDate: indianDate(selected) } : {}) }, include: { uploadedBy: { select: { name: true } }, projectStage: { include: { stage: true } } }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.projectStage.findMany({ where: { organizationId: user.organizationId, projectId: id }, include: { stage: true } }),
  ]);
  stages.sort((a,b)=>a.stage.sortOrder-b.stage.sortOrder);
  const edit=["OWNER","PROJECT_MANAGER","SITE_SUPERVISOR"].includes(user.role);
  return <><PageHead eyebrow={project.code} title="Site photos" description={`${project.name} · Private site gallery`}/><SiteNav id={id}/><Flash error={query.error} success={query.success}/>
    {edit && <form action={uploadSitePhoto} className="card p-5 mb-6 grid md:grid-cols-2 gap-4"><input type="hidden" name="projectId" value={id}/><label className="field">Photos (JPEG, PNG, WebP; up to 4 × 8 MB)<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required/></label><label className="field">Site date<input name="date" type="date" defaultValue={selected} required/></label><label className="field">Stage<select name="projectStageId"><option value="">Unassigned</option>{stages.map(s=><option key={s.id} value={s.id}>{s.stage.name}</option>)}</select></label><label className="field">Caption<input name="caption" maxLength={300} placeholder="North elevation after plaster"/></label><div className="md:col-span-2"><button className="btn" type="submit">Upload photos</button></div></form>}
    <form className="mb-4 flex flex-wrap gap-3 items-end"><label className="field">Filter date<input type="date" name="date" defaultValue={query.date ?? ""}/></label><button className="btn btn-secondary" type="submit">Filter</button><a className="btn btn-secondary" href={`/projects/${id}/photos`}>All</a></form>
    {photos.length?<div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{photos.map(p=><figure className="card overflow-hidden" key={p.id}><a href={`/api/site-photos/${p.id}`} target="_blank" rel="noreferrer"><Image unoptimized src={`/api/site-photos/${p.id}`} alt={p.caption || `Site photo ${day(p.siteDate ?? p.createdAt)}`} width={800} height={600} className="w-full h-56 object-cover bg-[#e5ede6]"/></a><figcaption className="p-4"><div className="font-semibold">{p.caption || "Site photo"}</div><div className="text-xs text-[#718173] mt-1">{day(p.siteDate ?? p.createdAt)} · {p.projectStage?.stage.name ?? "General"} · {p.uploadedBy.name}</div></figcaption></figure>)}</div>:<Empty text="No photos for this site/date yet."/>}
  </>;
}
