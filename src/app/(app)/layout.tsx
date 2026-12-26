import Link from "next/link";
import { Building2, LayoutDashboard, FolderKanban, Receipt, UsersRound, Handshake, Wallet, Settings2, CalendarDays, Plus, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { logout } from "@/lib/actions";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/today", label: "Today", icon: CalendarDays },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/workers", label: "Workers", icon: UsersRound },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/vendors", label: "Vendors", icon: Handshake },
  { href: "/clients", label: "Clients", icon: UsersRound },
  { href: "/accounts", label: "Accounts", icon: Wallet },
];
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const org = await db.organization.findUnique({ where: { id: user.organizationId }, select: { name: true } });
  return <div className="min-h-screen md:flex">
    <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[#193d31] text-white px-4 py-6 sticky top-0 h-screen">
      <Link href="/dashboard" className="flex items-center gap-3 px-3 mb-10 text-lg font-bold"><span className="p-2 bg-white/10 rounded-xl"><Building2 size={22}/></span><span>Site Manager</span></Link>
      <div className="px-3 mb-5 text-xs uppercase tracking-widest text-[#a8c7b3]">{org?.name ?? "Company"}</div>
      <nav className="space-y-1">{items.filter(item => (item.href !== "/expenses" || user.role !== "VIEWER") && (!["/accounts", "/vendors", "/clients"].includes(item.href) || can(user, "manageFinance"))).map(item => <Link key={item.href} href={item.href} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#d4e5d8] hover:bg-white/10 hover:text-white"><item.icon size={18}/>{item.label}</Link>)}</nav>
      {user.role === "OWNER" && <div className="mt-2"><Link href="/settings/users" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-[#d4e5d8] hover:bg-white/10"><Settings2 size={18}/>Team settings</Link><Link href="/settings/stages" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-[#d4e5d8] hover:bg-white/10"><Settings2 size={18}/>Stages</Link></div>}
      <div className="mt-auto border-t border-white/15 pt-5 px-3"><div className="text-sm font-semibold">{user.name}</div><div className="text-xs text-[#a8c7b3] mt-1">{user.role.replaceAll("_", " ")}</div><form action={logout}><button className="flex items-center gap-2 mt-5 text-sm text-[#cde0d1]" type="submit"><LogOut size={16}/>Sign out</button></form></div>
    </aside>
    <div className="min-w-0 flex-1"><header className="md:hidden sticky top-0 z-10 bg-[#193d31] text-white h-16 px-5 flex items-center justify-between"><Link href="/dashboard" className="flex items-center gap-2 font-bold"><Building2 size={23}/>Site Manager</Link><span className="text-xs text-[#c5dacb]">{user.name}</span></header><main className="max-w-7xl mx-auto p-4 pb-28 md:p-9">{children}</main></div>
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#dce4dc] flex justify-around px-1 py-2 shadow-xl">
      <Link href="/dashboard" className="flex flex-col items-center gap-1 px-2 py-1 text-[11px] text-[#406d50]"><LayoutDashboard size={22}/>Home</Link>
      <Link href="/projects" className="flex flex-col items-center gap-1 px-2 py-1 text-[11px] text-[#406d50]"><FolderKanban size={22}/>Sites</Link>
      {can(user,"createExpense") && <Link href="/expenses#new" className="flex flex-col items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#1d513b]"><span className="rounded-full bg-[#1d513b] text-white p-1"><Plus size={20}/></span>Add</Link>}
      {user.role !== "VIEWER" && <Link href="/expenses" className="flex flex-col items-center gap-1 px-2 py-1 text-[11px] text-[#406d50]"><Receipt size={22}/>Expenses</Link>}
      <Link href="/today" className="flex flex-col items-center gap-1 px-2 py-1 text-[11px] text-[#406d50]"><CalendarDays size={22}/>Today</Link>
    </nav>
  </div>;
}

