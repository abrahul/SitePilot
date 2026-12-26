import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export type PhotoProvider = "s3" | "local";
const root = path.join(process.cwd(), ".local-uploads");
function client() {
  const region = process.env.S3_REGION || "ap-south-1";
  return new S3Client({ region, ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}) });
}
export function photoType(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)) return { mime: "image/png", ext: "png" };
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}
export async function savePhoto(organizationId: string, projectId: string, bytes: Uint8Array, mime: string, ext: string) {
  const key = `${organizationId}/${projectId}/${randomUUID()}.${ext}`;
  if (process.env.S3_BUCKET) {
    await client().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: bytes, ContentType: mime, ServerSideEncryption: "AES256" }));
    return { key, provider: "s3" as PhotoProvider };
  }
  if (process.env.NODE_ENV === "production") throw new Error("Photo storage is not configured. Set S3_BUCKET and S3_REGION.");
  await mkdir(path.dirname(path.join(root, key)), { recursive: true });
  await writeFile(path.join(root, key), bytes, { flag: "wx" });
  return { key, provider: "local" as PhotoProvider };
}
export async function loadPhoto(key: string, provider: string) {
  if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/[a-f0-9-]+\.(jpg|png|webp)$/.test(key)) throw new Error("Invalid photo key.");
  if (provider === "s3") {
    if (!process.env.S3_BUCKET) throw new Error("Photo storage is not configured.");
    const result = await client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    if (!result.Body) throw new Error("Photo missing.");
    return result.Body.transformToByteArray();
  }
  if (provider === "local") return readFile(path.join(root, key));
  throw new Error("Unknown photo provider.");
}
export async function removePhoto(key: string, provider: PhotoProvider) {
  if (provider === "s3" && process.env.S3_BUCKET) await client().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  if (provider === "local") await unlink(path.join(root, key));
}
