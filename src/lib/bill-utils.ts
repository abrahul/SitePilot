import { Prisma, type ExpensePaymentStatus, type ExpenseStatus } from "@prisma/client";

export function billType(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0,5)) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)) return { mime: "image/png", ext: "png" };
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}
export function cleanBillName(value: string) { return value.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) || "bill"; }
export function paymentState(status: ExpenseStatus, amount: Prisma.Decimal, paid: Prisma.Decimal): ExpensePaymentStatus {
  if (status === "VOID") return "CANCELLED";
  if (paid.gte(amount)) return "PAID";
  if (paid.gt(0)) return "PARTIALLY_PAID";
  return "UNPAID";
}
