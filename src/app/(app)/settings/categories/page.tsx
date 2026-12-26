import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { createCategory, updateCategory } from "@/lib/actions";
import { PageHead, Flash, Empty } from "@/components/ui";

export default async function Categories({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const user = await requireUser(); const messages = await searchParams;
  if (!can(user,"manageSettings")) return <Empty text="Category settings are available to owners."/>;
  const categories = await db.expenseCategory.findMany({ where: { organizationId: user.organizationId }, include: { parent: { select: { name: true } }, _count: { select: { children: true } } }, orderBy: [{ parentId: "asc" }, { name: "asc" }] });
  const parents = categories.filter(c=>!c.parentId);
  return <><PageHead eyebrow="Settings" title="Expense categories" description="Edit trades and cost groups used by expense entry." action={<Link href="/settings/stages" className="btn btn-secondary">Stages</Link>}/><Flash {...messages}/>
    <details className="card p-5 mb-6"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Add category</summary><form action={createCategory} className="grid md:grid-cols-2 gap-4 mt-5"><label className="field">Name<input name="name" required minLength={2}/></label><label className="field">Parent<select name="parentId"><option value="">Top level</option>{parents.filter(p=>p.active).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="btn w-fit" type="submit">Save category</button></form></details>
    {categories.length?<div className="grid md:grid-cols-2 gap-3">{categories.map(c=><form key={c.id} action={updateCategory} className="card p-4 grid grid-cols-2 gap-3"><input type="hidden" name="id" value={c.id}/><label className="field col-span-2">Name<input name="name" defaultValue={c.name} required/></label><label className="field">Parent<select name="parentId" defaultValue={c.parentId ?? ""}><option value="">Top level</option>{parents.filter(p=>p.id!==c.id && (p.active || p.id===c.parentId)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="flex gap-2 items-end pb-3 text-sm"><input type="checkbox" name="active" defaultChecked={c.active}/>Active</label><div className="col-span-2 flex justify-between items-center"><span className="text-xs text-[#718173]">{c.parent?.name ?? "Top level"} · {c._count.children} children</span><button className="btn btn-secondary" type="submit">Save</button></div></form>)}</div>:<Empty text="No categories yet. Add Materials, Labour and other cost types."/>}
  </>;
}
