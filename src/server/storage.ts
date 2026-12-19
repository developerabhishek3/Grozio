import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Local-disk storage driver. For production, point STORAGE_DIR at a persistent volume
// or replace these two functions with an S3-compatible client (Supabase Storage, R2, S3).
const ROOT = process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage");
const MAX_BYTES = 12 * 1024 * 1024;
const TARGET_BYTES = 900 * 1024;

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/webp", ext: "webp", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { mime: "application/pdf", ext: "pdf", test: (b) => b.subarray(0, 5).toString() === "%PDF-" },
];

export class UploadError extends Error {}

async function compressImage(buf: Buffer): Promise<{ buf: Buffer; mime: string; ext: string } | null> {
  try {
    const sharp = (await import("sharp")).default;
    let quality = 82;
    let out = Buffer.from(await sharp(buf, { failOn: "none" }).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality, mozjpeg: true }).toBuffer());
    while (out.length > TARGET_BYTES && quality > 50) {
      quality -= 10;
      out = Buffer.from(await sharp(buf, { failOn: "none" }).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality, mozjpeg: true }).toBuffer());
    }
    return { buf: out, mime: "image/jpeg", ext: "jpg" };
  } catch (e) {
    console.error("[upload] compress failed", e);
    return null;
  }
}

/** Validates by magic bytes (not the client-supplied type) and stores under pub/ or priv/. */
export async function saveUpload(file: File, visibility: "pub" | "priv", allowPdf = false): Promise<{ key: string; mime: string }> {
  if (file.size === 0) throw new UploadError("Empty file");
  if (file.size > MAX_BYTES) throw new UploadError("File larger than 12 MB");
  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  let sig = SIGNATURES.find((s) => s.test(buf));
  // Phone cameras often send HEIC / huge JPEGs — convert so proof photos always store.
  if (!sig || (sig.mime.startsWith("image/") && buf.length > TARGET_BYTES)) {
    const compressed = await compressImage(buf);
    if (compressed) {
      buf = compressed.buf;
      sig = { mime: compressed.mime, ext: compressed.ext, test: () => true };
    }
  }
  if (!sig || (sig.mime === "application/pdf" && !allowPdf)) throw new UploadError("Unsupported file type. Use JPG, PNG or WebP.");
  const key = `${visibility}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${sig.ext}`;
  const full = path.join(/* turbopackIgnore: true */ ROOT, key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ full, buf);
  return { key, mime: sig.mime };
}

export async function readUpload(key: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!/^(pub|priv)\/\d{4}-\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(key)) return null;
  try {
    const data = await readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ ROOT, key));
    const ext = key.split(".").pop()!;
    const mime = SIGNATURES.find((s) => s.ext === ext)!.mime;
    return { data, mime };
  } catch {
    return null;
  }
}

export { publicUrl } from "@/lib/media";
