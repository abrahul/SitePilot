import { accountBalance } from "@/lib/finance";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { createAccount } from "@/lib/actions";
import { PageHead, Flash, Empty } from "@/components/ui";
import { money } from "@/lib/format";

export default async function Accounts({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const user = await requireUser(); const messages = await searchParams;
  if (!can(user,"manageFinance")) return <Empty text="Cash and bank accounts are available to finance staff."/>;
  const accounts = await db.financialAccount.findMany({ where: { organizationId: user.organizationId }, include: { transactions: { select: { amount: true, direction: true } } }, orderBy: { name: "asc" } });
  return <><PageHead eyebrow="Cash ledger" title="Financial accounts" description="Opening balance plus money in minus money out."/><Flash {...messages}/><details className="card p-5 mb-6" id="new"><summary className="font-semibold cursor-pointer text-[#24513b]">+ Add account</summary><form action={createAccount} className="grid md:grid-cols-3 gap-4 mt-5"><label className="field">Account name<input name="name" required placeholder="SBI Current Account"/></label><label className="field">Type<select name="type"><option value="CASH">Cash</option><option value="BANK">Bank</option><option value="UPI">UPI</option></select></label><label className="field">Opening balance (₹)<input name="openingBalance" type="number" min="0" step="0.01" defaultValue="0" required/></label><button className="btn w-fit" type="submit">Save account</button></form></details>{accounts.length?<div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{accounts.map(a=><div key={a.id} className="card p-6"><div className="eyebrow">{a.type}</div><h2 className="text-lg font-semibold mt-2">{a.name}</h2><div className="text-3xl font-semibold mt-6">{money(accountBalance(a.openingBalance, a.transactions))}</div><div className="text-xs text-[#7a897c] mt-2">Current balance</div></div>)}</div>:<Empty text="No accounts yet. Add office cash or bank account to record payments."/>}</>;
}

