import { Prisma } from "@prisma/client";

export const money = (value: Prisma.Decimal | number | string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value));
export const day = (value: Date | string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
export function decimal(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) <= 0) throw new Error("Enter a positive amount with up to two decimal places.");
  return new Prisma.Decimal(value);
}
export function nonnegativeDecimal(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Enter a valid non-negative amount.");
  return new Prisma.Decimal(value);
}
