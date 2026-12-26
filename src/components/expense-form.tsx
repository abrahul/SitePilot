"use client";

import { useState, useSyncExternalStore } from "react";
import { createExpense } from "@/lib/expense-actions";

type Project = { id: string; name: string; stages: { id: string; name: string }[] };
type Choice = { id: string; name: string };
type Category = Choice & { parentName: string | null };
type Props = { projects: Project[]; vendors: Choice[]; categories: Category[]; accounts: Choice[]; initialProjectId?: string; today: string; open?: boolean };
type Recent = { projectId?: string; categoryId?: string; vendorId?: string; accountId?: string };
const key = "site-manager:expense-recent";
const subscribe = (listener: () => void) => { window.addEventListener("storage", listener); return () => window.removeEventListener("storage", listener); };
const snapshot = () => { try { return localStorage.getItem(key) ?? "{}"; } catch { return "{}"; } };
const serverSnapshot = () => "{}";

export function ExpenseForm({ projects, vendors, categories, accounts, initialProjectId, today, open }: Props) {
  const recentRaw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  let recent: Recent = {};
  try { const parsed: unknown = JSON.parse(recentRaw); if (parsed && typeof parsed === "object") recent = parsed as Recent; } catch { /* Invalid browser preference. */ }
  const [projectChoice, setProjectId] = useState<string | null>(null);
  const [categoryChoice, setCategoryId] = useState<string | null>(null);
  const [vendorChoice, setVendorId] = useState<string | null>(null);
  const [accountChoice, setAccountId] = useState<string | null>(null);
  const projectId = projectChoice ?? initialProjectId ?? (projects.some(p=>p.id===recent.projectId) ? recent.projectId! : "");
  const categoryId = categoryChoice ?? (categories.some(c=>c.id===recent.categoryId) ? recent.categoryId! : "");
  const vendorId = vendorChoice ?? (vendors.some(v=>v.id===recent.vendorId) ? recent.vendorId! : "");
  const accountId = accountChoice ?? (accounts.some(a=>a.id===recent.accountId) ? recent.accountId! : "");
  const [payment, setPayment] = useState<"UNPAID" | "PAID">("UNPAID");
  const [categorySearch, setCategorySearch] = useState("");
  const [vendorSearch, setVendorSearch] = useState("");
  const stageOptions = projects.find(p=>p.id===projectId)?.stages ?? [];
  const filteredCategories = categories.filter(c=>!categorySearch || `${c.parentName ?? ""} ${c.name}`.toLowerCase().includes(categorySearch.toLowerCase()) || c.id===categoryId);
  const filteredVendors = vendors.filter(v=>!vendorSearch || v.name.toLowerCase().includes(vendorSearch.toLowerCase()) || v.id===vendorId);
  return <details className="card p-5 mb-6" id="new" open={open || undefined}><summary className="font-semibold cursor-pointer text-[#24513b]">+ Quick expense</summary>
    <form action={createExpense} className="grid md:grid-cols-2 gap-4 mt-5" onSubmit={() => { try { localStorage.setItem(key, JSON.stringify({ projectId, categoryId, vendorId, accountId })); } catch { /* optional preference */ } }}>
      <label className="field">Project<select name="projectId" value={projectId} onChange={e=>setProjectId(e.target.value)} required><option value="">Select site</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="field">Amount, including tax (₹)<input name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required/></label>
      <div className="field"><label htmlFor="category-search">Category</label><input id="category-search" type="search" value={categorySearch} onChange={e=>setCategorySearch(e.target.value)} placeholder="Search category"/><select name="categoryId" value={categoryId} onChange={e=>setCategoryId(e.target.value)} required aria-label="Expense category"><option value="">Select category</option>{filteredCategories.map(c=><option key={c.id} value={c.id}>{c.parentName ? `${c.parentName} / ` : ""}{c.name}</option>)}</select></div>
      <div className="field"><label htmlFor="vendor-search">Vendor</label><input id="vendor-search" type="search" value={vendorSearch} onChange={e=>setVendorSearch(e.target.value)} placeholder="Search vendor"/><select name="vendorId" value={vendorId} onChange={e=>setVendorId(e.target.value)} aria-label="Vendor"><option value="">No vendor</option>{filteredVendors.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
      {!vendorId && <label className="field">Payee name<input name="payeeName" maxLength={120} placeholder="Local shop / person" required/></label>}
      <label className="field">Payment status<select name="initialPayment" value={payment} onChange={e=>setPayment(e.target.value as "UNPAID" | "PAID")}><option value="UNPAID">Unpaid / credit</option><option value="PAID">Paid now</option></select></label>
      {payment==="PAID" && <><label className="field">Payment method<select name="paymentMethod" defaultValue="CASH"><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CHEQUE">Cheque</option><option value="OTHER">Other</option></select></label><label className="field">Paid from account<select name="accountId" value={accountId} onChange={e=>setAccountId(e.target.value)} required><option value="">Select account</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label></>}
      {payment==="UNPAID" && <input type="hidden" name="paymentMethod" value="CREDIT"/>}
      <label className="field md:col-span-2">Description (optional)<input name="description" maxLength={500} placeholder="50 bags cement for slab"/></label>
      <label className="field md:col-span-2">Bill photos or PDFs (up to 3 × 10 MB)<input name="bills" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple required/></label>
      <details className="md:col-span-2 border-t pt-4"><summary className="font-semibold cursor-pointer text-[#2d6749]">Invoice, tax & more</summary><div className="grid md:grid-cols-2 gap-4 mt-4"><label className="field">Expense date<input name="date" type="date" defaultValue={today} required/></label><label className="field">Stage<select name="projectStageId"><option value="">Unassigned</option>{stageOptions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="field">Tax included (₹)<input name="taxAmount" type="number" min="0" step="0.01" defaultValue="0"/></label><label className="field">Invoice number<input name="invoiceNumber" maxLength={80}/></label><label className="field">Invoice date<input name="invoiceDate" type="date"/></label><label className="field md:col-span-2">Notes<textarea name="notes" maxLength={2000} rows={2}/></label></div></details>
      <div className="md:col-span-2"><button className="btn" type="submit">Save expense</button></div>
    </form>
  </details>;
}
