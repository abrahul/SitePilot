import { describe, expect, it } from "vitest";
import { accountBalance, payable, sumMoney } from "./finance";

describe("financial separation", () => {
  it("vendor payment reduces payable but never incurred project cost", () => {
    const invoice = "100000.00";
    const paid = ["60000.00"];
    expect(payable(invoice, paid).toString()).toBe("40000");
    expect(sumMoney([invoice]).toString()).toBe("100000");
  });
  it("client receipt increases cash without reducing project cost", () => {
    expect(accountBalance("0", [{ direction: "IN", amount: "250000" }]).toString()).toBe("250000");
    expect(sumMoney(["100000"]).toString()).toBe("100000");
  });
  it("transfer between own accounts preserves combined cash", () => {
    const source = accountBalance("50000", [{ direction: "OUT", amount: "12000" }]);
    const destination = accountBalance("10000", [{ direction: "IN", amount: "12000" }]);
    expect(source.plus(destination).toString()).toBe("60000");
  });
  it("keeps paise exact", () => { expect(payable("100.10", ["60.05"]).toString()).toBe("40.05"); });
});
