import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
export { billType, cleanBillName } from "@/lib/bill-utils";

type Provider = "s3" | "local";
const root = path.join(process.cwd(), ".local-uploads");
const validKey = /^bills\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/[a-f0-9-]+\.(jpg|png|webp|pdf)$/;
function client() {
  return new S3Client({ region: process.env.S3_REGION || "ap-south-1", ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}) });
}
export async function saveBill(organizationId: string, projectId: string, bytes: Uint8Array, mime: string, ext: string) {
  const key = `bills/${organizationId}/${projectId}/${randomUUID()}.${ext}`;
  if (process.env.S3_BUCKET) {
    await client().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: bytes, ContentType: mime, ServerSideEncryption: "AES256" }));
    return { key, provider: "s3" as Provider };
  }
  if (process.env.NODE_ENV === "production") throw new Error("Bill storage is not configured. Set S3_BUCKET and S3_REGION.");
  await mkdir(path.dirname(path.join(root, key)), { recursive: true });
  await writeFile(path.join(root, key), bytes, { flag: "wx" });
  return { key, provider: "local" as Provider };
}
export async function loadBill(key: string, provider: string) {
  if (!validKey.test(key)) throw new Error("Invalid bill key.");
  if (provider === "s3") {
    if (!process.env.S3_BUCKET) throw new Error("Bill storage is not configured.");
    const result = await client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    if (!result.Body) throw new Error("Bill missing.");
    return result.Body.transformToByteArray();
  }
  if (provider === "local") return readFile(path.join(root, key));
  throw new Error("Unknown bill provider.");
}
export async function removeBill(key: string, provider: Provider) {
  if (!validKey.test(key)) return;
  if (provider === "s3" && process.env.S3_BUCKET) await client().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  if (provider === "local") await unlink(path.join(root, key));
}
