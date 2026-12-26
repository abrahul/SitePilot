import { payable, sumMoney } from "@/lib/finance";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { createVendor } from "@/lib/actions";
import { PageHead, Flash, Empty } from "@/components/ui";
import { money } from "@/lib/format";
import Link from "next/link";

export default async function Vendors({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const user = await requireUser(); const messages = await searchParams;
  if (!can(user,"manageFinance")) return <Empty text="Vendor balances are available to finance staff."/>;
  const vendors = await db.vendor.findMany({ where: { organizationId: user.organizationId }, include: { expenses: { where: { status: { in: ["APPROVED", "PENDING_APPROVAL"] } }, select: { amount: true } }, payments: { select: { amount: true } } }, orderBy: { name: "asc" } });
  return <><PageHead eyebrow="Trade partners" title="Vendors & suppliers" description="See suppliers, contractors and balances." action={<a className="btn btn-secondary" href="/vendors/payments">Supplier payments</a>}/><Flash {...messages}/>{can(user,"manageFinance") && <details className="card p-5 mb-6" id="new"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Add vendor</summary><form action={createVendor} className="grid md:grid-cols-2 gap-4 mt-5"><label className="field">Vendor name<input name="name" required/></label><label className="field">Type<select name="type"><option value="SUPPLIER">Supplier</option><option value="CONTRACTOR">Contractor</option><option value="LABOUR_CONTRACTOR">Labour contractor</option><option value="TRANSPORTER">Transporter</option><option value="EQUIPMENT_PROVIDER">Equipment provider</option><option value="SERVICE_PROVIDER">Service provider</option></select></label><label className="field">Phone<input name="phone" type="tel"/></label><label className="field">GST number<input name="gstNumber"/></label><button className="btn w-fit" type="submit">Save vendor</button></form></details>}{vendors.length?<div className="card overflow-hidden"><table className="data-table"><thead><tr><th>Vendor</th><th>Type</th><th>Phone</th><th>Outstanding</th></tr></thead><tbody>{vendors.map(v=><tr key={v.id}><td className="font-semibold"><Link href={`/expenses?vendorId=${v.id}`} className="text-[#2d6749] hover:underline">{v.name}</Link></td><td>{v.type.replaceAll("_"," ")}</td><td>{v.phone||"—"}</td><td className="font-semibold">{money(payable(sumMoney(v.expenses.map(e=>e.amount)), v.payments.map(p=>p.amount)))}</td></tr>)}</tbody></table></div>:<Empty text="No vendors yet. Add your cement, steel or trade suppliers here."/>}</>;
}



