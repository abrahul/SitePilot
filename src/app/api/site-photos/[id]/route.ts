import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectWhere } from "@/lib/permissions";
import { loadPhoto } from "@/lib/photo-storage";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await context.params;
  const photo = await db.sitePhoto.findFirst({ where: { id, organizationId: user.organizationId, project: projectWhere(user) }, select: { storageKey: true, storageProvider: true, mimeType: true } });
  if (!photo) return new Response("Not found", { status: 404 });
  try {
    const bytes = await loadPhoto(photo.storageKey, photo.storageProvider);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": photo.mimeType, "Content-Length": String(bytes.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch { return new Response("Photo unavailable", { status: 503 }); }
}
