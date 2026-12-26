import { payable } from "@/lib/finance";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { createVendorPayment } from "@/lib/actions";
import { money, day } from "@/lib/format";
import { PageHead, Flash, Empty } from "@/components/ui";

export default async function VendorPayments({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
 const user = await requireUser(); const messages = await searchParams;
 if (!can(user,"manageFinance")) return <Empty text="Supplier payments are available to finance staff."/>;
 const [expenses, accounts, payments] = await Promise.all([
   db.expense.findMany({ where: { organizationId: user.organizationId, status: "APPROVED", vendorId: { not: null } }, include: { vendor: true, payments: { select: { amount: true } } }, orderBy: { date: "desc" }, take: 100 }),
   db.financialAccount.findMany({ where: { organizationId: user.organizationId, active: true }, orderBy: { name: "asc" } }),
   db.vendorPayment.findMany({ where: { organizationId: user.organizationId }, include: { vendor: true, account: true, expense: { select: { number: true } } }, orderBy: { date: "desc" }, take: 50 }),
 ]);
 const unpaid = expenses.filter(e=>payable(e.amount,e.payments.map(p=>p.amount)).gt(0));
 return <><div className="mb-5"><Link href="/vendors" className="text-sm text-[#387653] font-semibold">← Vendors</Link></div><PageHead eyebrow="Payables" title="Supplier payments" description="Payments reduce liabilities, never project cost."/><Flash {...messages}/><details className="card p-5 mb-6"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Record payment</summary><form action={createVendorPayment} className="grid md:grid-cols-2 gap-4 mt-5"><label className="field">Supplier invoice<select name="expenseId" required><option value="">Select unpaid invoice</option>{unpaid.map(e=><option key={e.id} value={e.id}>{e.vendor?.name} · {e.number} · payable {money(payable(e.amount,e.payments.map(p=>p.amount)))}</option>)}</select></label><label className="field">Pay from account<select name="accountId" required><option value="">Select account</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label className="field">Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required/></label><label className="field">Method<select name="method"><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option></select></label><label className="field">Reference<input name="reference" placeholder="UTR / cheque number"/></label><div className="md:col-span-2"><button type="submit" className="btn">Save payment</button></div></form></details>{payments.length?<div className="card overflow-hidden"><table className="data-table"><thead><tr><th>Date</th><th>Vendor</th><th>Invoice</th><th>Account</th><th>Paid</th></tr></thead><tbody>{payments.map(p=><tr key={p.id}><td>{day(p.date)}</td><td className="font-semibold">{p.vendor.name}</td><td>{p.expense.number}</td><td>{p.account.name}</td><td className="font-semibold">{money(p.amount)}</td></tr>)}</tbody></table></div>:<Empty text="No supplier payments yet. Record a payment when a vendor invoice is settled."/>}</>;
}

