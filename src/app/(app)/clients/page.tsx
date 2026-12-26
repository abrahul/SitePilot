import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/actions";
import { PageHead, Flash, Empty } from "@/components/ui";

export default async function Clients({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const user = await requireUser(); const messages = await searchParams;
  if (!can(user,"manageProjects") && user.role !== "ACCOUNTANT") return <Empty text="Client directory is available to management and accounts."/>;
  const clients = await db.client.findMany({ where: { organizationId: user.organizationId }, include: { _count: { select: { projects: true } } }, orderBy: { name: "asc" } });
  return <><PageHead eyebrow="People" title="Clients" description="Project owners and billing contacts." action={<a className="btn btn-secondary" href="/clients/receipts">Client receipts</a>}/><Flash {...messages}/>{can(user,"manageProjects") && <details className="card p-5 mb-6" id="new"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Add client</summary><form action={createClient} className="grid md:grid-cols-2 gap-4 mt-5"><label className="field">Name<input name="name" required/></label><label className="field">Phone<input name="phone" type="tel"/></label><label className="field">Email<input name="email" type="email"/></label><label className="field">Address<input name="address"/></label><button className="btn w-fit" type="submit">Save client</button></form></details>}{clients.length?<div className="card overflow-hidden"><table className="data-table"><thead><tr><th>Client</th><th>Phone</th><th>Email</th><th>Projects</th></tr></thead><tbody>{clients.map(c=><tr key={c.id}><td className="font-semibold">{c.name}</td><td>{c.phone||"—"}</td><td>{c.email||"—"}</td><td>{c._count.projects}</td></tr>)}</tbody></table></div>:<Empty text="No clients yet. Add your first client before creating a project."/>}</>;
}

