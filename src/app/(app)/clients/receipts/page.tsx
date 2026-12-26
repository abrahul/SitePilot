import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { createClientReceipt } from "@/lib/actions";
import { money, day } from "@/lib/format";
import { PageHead, Flash, Empty } from "@/components/ui";

export default async function ClientReceipts({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
 const user = await requireUser(); const messages = await searchParams;
 if (!can(user,"manageFinance")) return <Empty text="Client receipts are available to finance staff."/>;
 const [projects, accounts, receipts] = await Promise.all([
   db.project.findMany({ where: { organizationId: user.organizationId }, include: { client: true }, orderBy: { name: "asc" } }),
   db.financialAccount.findMany({ where: { organizationId: user.organizationId, active: true }, orderBy: { name: "asc" } }),
   db.clientReceipt.findMany({ where: { organizationId: user.organizationId }, include: { project: true, account: true }, orderBy: { date: "desc" }, take: 50 }),
 ]);
 return <><div className="mb-5"><Link href="/clients" className="text-sm text-[#387653] font-semibold">← Clients</Link></div><PageHead eyebrow="Money received" title="Client receipts" description="Record incoming cash separately from project expenses."/><Flash {...messages}/><details className="card p-5 mb-6"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Record receipt</summary><form action={createClientReceipt} className="grid md:grid-cols-2 gap-4 mt-5"><label className="field">Project / client<select name="projectId" required><option value="">Select project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.client.name}</option>)}</select></label><label className="field">Receive into account<select name="accountId" required><option value="">Select account</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label className="field">Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required/></label><label className="field">Method<select name="method"><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option></select></label><label className="field">Reference<input name="reference" placeholder="UTR / cheque number"/></label><div className="md:col-span-2"><button type="submit" className="btn">Save receipt</button></div></form></details>{receipts.length?<div className="card overflow-hidden"><table className="data-table"><thead><tr><th>Date</th><th>Project</th><th>Account</th><th>Reference</th><th>Received</th></tr></thead><tbody>{receipts.map(r=><tr key={r.id}><td>{day(r.date)}</td><td className="font-semibold">{r.project.name}</td><td>{r.account.name}</td><td>{r.reference||"—"}</td><td className="font-semibold">{money(r.amount)}</td></tr>)}</tbody></table></div>:<Empty text="No client receipts yet. Record the first advance or milestone payment."/>}</>;
}
