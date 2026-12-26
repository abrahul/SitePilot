import { currentUser } from "@/lib/auth";
import { login } from "@/lib/actions";
import { redirect } from "next/navigation";
import { Building2, HardHat } from "lucide-react";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUser()) redirect("/dashboard");
  const { error } = await searchParams;
  return <main className="min-h-screen grid lg:grid-cols-2 bg-[#f6f7f2]">
    <section className="hidden lg:flex flex-col justify-between bg-[#193d31] text-white p-14">
      <div className="flex items-center gap-3 font-bold text-xl"><span className="p-2 rounded-xl bg-white/10"><Building2 size={26}/></span> Site Manager</div>
      <div><div className="eyebrow !text-[#a8ceb5] mb-5">Built for site work</div><h1 className="text-6xl leading-[1.07] font-semibold max-w-xl">Every site.<br/>Every rupee.<br/>One clear view.</h1><p className="text-[#c3d6c9] mt-8 text-lg max-w-lg">Daily progress and project finances in one practical workspace.</p></div>
      <div className="text-sm text-[#9dc1a8]">Construction operations • Kerala, India</div>
    </section>
    <section className="flex items-center justify-center p-6"><div className="w-full max-w-md">
      <div className="lg:hidden flex items-center gap-3 text-xl font-bold mb-12"><HardHat className="text-[#2f6b4d]"/> Site Manager</div>
      <div className="eyebrow mb-3">Welcome back</div><h2 className="text-4xl font-semibold tracking-tight mb-3">Sign in</h2><p className="text-[#64766a] mb-8">Access your construction workspace.</p>
      {error && <p className="rounded-xl bg-red-50 text-red-700 p-4 mb-5" role="alert">{error}</p>}
      <form action={login} className="space-y-5"><label className="field">Email<input name="email" type="email" autoComplete="username" required placeholder="you@company.com"/></label><label className="field">Password<input name="password" type="password" autoComplete="current-password" required/></label><button className="btn w-full" type="submit">Sign in</button></form>
      <p className="text-sm text-[#718278] mt-7">Accounts are created by your company owner.</p>
    </div></section>
  </main>;
}
