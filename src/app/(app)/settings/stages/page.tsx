import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHead, Flash, Empty } from "@/components/ui";
import { createStageTemplate, updateStageTemplate } from "@/lib/site-actions";
export default async function Stages({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const user = await requireUser(); const messages = await searchParams;
  if (user.role !== "OWNER") return <Empty text="Stage settings are available to owners."/>;
  const stages = await db.constructionStage.findMany({ where: { organizationId: user.organizationId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  return <><PageHead eyebrow="Settings" title="Construction stages" description="Company stage sequence. New projects copy active stages."/><Flash {...messages}/><details className="card p-5 mb-6"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Add stage</summary><form action={createStageTemplate} className="flex flex-wrap gap-3 mt-4"><input name="name" className="border rounded-lg px-3 py-2 flex-1 min-w-48" placeholder="Stage name" required/><button className="btn" type="submit">Add stage</button></form></details><div className="grid gap-2">{stages.map(stage=><form key={stage.id} action={updateStageTemplate} className="card p-3 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_7rem_7rem_auto] items-end gap-3"><input type="hidden" name="id" value={stage.id}/><label className="field">Stage<input name="name" defaultValue={stage.name} required/></label><label className="field">Order<input name="sortOrder" type="number" min="0" max="9999" defaultValue={stage.sortOrder} required/></label><label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={stage.active}/>Active</label><button className="btn btn-secondary" type="submit">Save</button></form>)}</div></>;
}
