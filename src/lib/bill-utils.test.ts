import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { billType, cleanBillName, paymentState } from "./bill-utils";

describe("expense bills and settlement", () => {
  it("recognizes supported bills by file bytes", () => {
    expect(billType(new TextEncoder().encode("%PDF-1.7"))?.mime).toBe("application/pdf");
    expect(billType(new Uint8Array([0xff,0xd8,0xff,0x00]))?.ext).toBe("jpg");
    expect(billType(new TextEncoder().encode("<svg/>"))).toBeNull();
    expect(cleanBillName("a/b:c.pdf")).toBe("a_b_c.pdf");
  });
  it("derives payment status without treating payment as extra cost", () => {
    const amount = new Prisma.Decimal("120000");
    expect(paymentState("APPROVED", amount, new Prisma.Decimal(0))).toBe("UNPAID");
    expect(paymentState("APPROVED", amount, new Prisma.Decimal("70000"))).toBe("PARTIALLY_PAID");
    expect(paymentState("APPROVED", amount, amount)).toBe("PAID");
    expect(paymentState("VOID", amount, new Prisma.Decimal(0))).toBe("CANCELLED");
  });
});
