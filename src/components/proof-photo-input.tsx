"use client";

import { useState } from "react";
import { Input } from "@/components/ui";

async function compressForUpload(file: File): Promise<File> {
  if (!file.type.startsWith("image/") && file.type !== "") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** Camera photos are compressed in the browser so delivery complete never hits the upload limit. */
export function ProofPhotoInput({ name = "proof" }: { name?: string }) {
  const [hint, setHint] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <Input
        type="file"
        name={name}
        accept="image/*"
        capture="environment"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          if (!file) {
            setHint(null);
            return;
          }
          try {
            const next = await compressForUpload(file);
            if (next !== file) {
              const dt = new DataTransfer();
              dt.items.add(next);
              input.files = dt.files;
            }
            setHint(`${Math.round((input.files?.[0]?.size ?? file.size) / 1024)} KB`);
          } catch {
            setHint(null);
          }
        }}
      />
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}
