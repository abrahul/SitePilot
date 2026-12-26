import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { attendanceCost, overallProgress, selectedSiteDate } from "./site-utils";

describe("site operations calculations", () => {
  it("totals direct-worker full, half and overtime cost exactly", () => {
    const wage = new Prisma.Decimal("1200");
    const days = ["PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT", "HALF_DAY"] as const;
    const total = days.reduce((sum, status) => sum.plus(attendanceCost(wage, "DIRECT_WORKER", status)), new Prisma.Decimal(0));
    expect(total.toString()).toBe("7800");
    expect(attendanceCost(wage, "DIRECT_WORKER", "OVERTIME").toString()).toBe("1800");
  });
  it("keeps contractor and monthly staff attendance out of direct wage accrual", () => {
    expect(attendanceCost(new Prisma.Decimal(1200), "CONTRACTOR_WORKER", "PRESENT").isZero()).toBe(true);
    expect(attendanceCost(new Prisma.Decimal(1200), "MONTHLY_STAFF", "PRESENT").isZero()).toBe(true);
  });
  it("averages configured project stages", () => { expect(overallProgress([100, 100, 50, 0])).toBe(63); });
  it("rejects invalid query dates", () => {
    expect(selectedSiteDate("2026-12-20")).toBe("2026-12-20");
    expect(selectedSiteDate("2026-02-31")).not.toBe("2026-02-31");
  });
});
