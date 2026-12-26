import type { CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canRole, type Permission } from "@/lib/role-policy";

export const can = (user: CurrentUser, permission: Permission) => canRole(user.role, permission);
export function assertPermission(user: CurrentUser, permission: Permission) {
  if (!can(user, permission)) throw new Error("You do not have permission for this action.");
}
export async function assertProjectAccess(user: CurrentUser, projectId: string) {
  const project = await db.project.findFirst({ where: { id: projectId, organizationId: user.organizationId, ...(can(user, "viewAllProjects") ? {} : { members: { some: { userId: user.id, organizationId: user.organizationId } } }) }, select: { id: true, clientId: true } });
  if (!project) throw new Error("Project not found or access denied.");
  return project;
}
export function projectWhere(user: CurrentUser) {
  return { organizationId: user.organizationId, ...(can(user, "viewAllProjects") ? {} : { members: { some: { userId: user.id, organizationId: user.organizationId } } }) };
}
