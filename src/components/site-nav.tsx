import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere } from "@/lib/permissions";

export async function siteContext(id: string) {
  const user = await requireUser();
  const project = await db.project.findFirst({ where: { ...projectWhere(user), id }, select: { id: true, name: true, code: true, completionPercent: true } });
  if (!project) notFound();
  return { user, project };
}
export async function SiteNav({ id }: { id: string }) {
  const user = await requireUser();
  const tabs = [
    ["Overview", `/projects/${id}`], ["Progress", `/projects/${id}/progress`], ["Reports", `/projects/${id}/daily-reports`],
    ["Labour", `/projects/${id}/labour`], ...(user.role === "VIEWER" ? [] : [["Costs", `/projects/${id}/expenses`]]), ["Photos", `/projects/${id}/photos`], ["Timeline", `/projects/${id}/timeline`],
  ];
  return <nav aria-label="Site sections" className="flex gap-2 overflow-x-auto pb-2 mb-6">{tabs.map(([label, href])=><Link key={href} href={href} className="whitespace-nowrap px-3 py-2 rounded-lg border border-[#dce4dc] bg-white text-sm font-semibold text-[#2d6749] hover:bg-[#f0f7f1]">{label}</Link>)}</nav>;
}
