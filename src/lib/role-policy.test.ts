import { describe, expect, it } from "vitest";
import { canRole } from "./role-policy";

describe("role policy", () => {
  it("restricts company finance and profit", () => {
    expect(canRole("SITE_SUPERVISOR", "manageFinance")).toBe(false);
    expect(canRole("PROJECT_MANAGER", "viewProfit")).toBe(false);
    expect(canRole("ACCOUNTANT", "viewProfit")).toBe(false);
    expect(canRole("OWNER", "viewProfit")).toBe(true);
  });
  it("viewer cannot mutate records", () => {
    expect(canRole("VIEWER", "createExpense")).toBe(false);
    expect(canRole("VIEWER", "manageProjects")).toBe(false);
  });
});
