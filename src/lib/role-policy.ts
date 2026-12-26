import type { Role } from "@prisma/client";
export type Permission = "manageUsers" | "manageSettings" | "manageProjects" | "manageFinance" | "createExpense" | "viewProfit" | "viewAllProjects";
const grants: Record<Role, readonly Permission[]> = {
  OWNER: ["manageUsers", "manageSettings", "manageProjects", "manageFinance", "createExpense", "viewProfit", "viewAllProjects"],
  ACCOUNTANT: ["manageFinance", "createExpense", "viewAllProjects"],
  PROJECT_MANAGER: ["createExpense"],
  SITE_SUPERVISOR: ["createExpense"],
  VIEWER: [],
};
export const canRole = (role: Role, permission: Permission) => grants[role].includes(permission);
