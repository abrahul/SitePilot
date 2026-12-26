import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere } from "@/lib/permissions";
import { loadBill } from "@/lib/bill-storage";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (user.role === "VIEWER") return new Response("Forbidden", { status: 403 });
  const { id } = await context.params;
  const bill = await db.expenseAttachment.findFirst({ where: { id, organizationId: user.organizationId, expense: { project: projectWhere(user) } }, select: { storageKey: true, storageProvider: true, mimeType: true } });
  if (!bill) return new Response("Not found", { status: 404 });
  try {
    const bytes = await loadBill(bill.storageKey, bill.storageProvider);
    const pdf = bill.mimeType === "application/pdf";
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": bill.mimeType, "Content-Length": String(bytes.length), "Content-Disposition": pdf ? 'attachment; filename="bill.pdf"' : "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch { return new Response("Bill unavailable", { status: 503 }); }
}
