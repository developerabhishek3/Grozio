import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { readUpload } from "@/server/storage";

export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (key.startsWith("priv/")) {
    // Private documents (KYC, licences): Super Admin, or the vendor/rider who uploaded them.
    const user = await getCurrentUser();
    if (!user) return new Response("Unauthorized", { status: 401 });
    if (user.role !== "ADMIN") {
      const ownsShopDoc = await db.shopDocument.count({ where: { fileKey: key, shop: { vendor: { userId: user.id } } } });
      const ownsRiderDoc = await db.deliveryProfile.count({ where: { userId: user.id, OR: [{ idDocKey: key }, { photoKey: key }] } });
      const ownsProof = ownsShopDoc || ownsRiderDoc ? 0 : await db.deliveryAssignment.count({ where: { proofPhotoKey: key, rider: { userId: user.id } } });
      if (!ownsShopDoc && !ownsRiderDoc && !ownsProof) return new Response("Forbidden", { status: 403 });
    }
  }
  const file = await readUpload(key);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "content-type": file.mime,
      "cache-control": key.startsWith("pub/") ? "public, max-age=31536000, immutable" : "private, no-store",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
    },
  });
}
