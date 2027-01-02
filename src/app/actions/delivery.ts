"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole, refreshSessionRole } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import type { ActionResult } from "@/components/action-form";
import { fdFile, fdString, runAction } from "@/server/action-utils";
import { audit } from "@/server/audit";
import { notifyAdmins } from "@/server/notify";
import { assertRider } from "@/server/rider";
import { saveUpload } from "@/server/storage";
import { getDefaultTown } from "@/server/store";
import { completeDelivery, confirmPickup, failDelivery, riderRespond, startDelivery } from "@/server/services/delivery";
import { OrderError } from "@/server/services/orders";

export async function registerRider(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole(["CUSTOMER", "DELIVERY"]);
    if (await db.deliveryProfile.count({ where: { userId: user.id } })) return { ok: true, redirect: "/delivery" };
    const d = z
      .object({
        fullName: z.string().min(2).max(80),
        address: z.string().min(5).max(250),
        idType: z.enum(["AADHAAR", "VOTER_ID", "PAN", "DL"]),
        idNumber: z.string().regex(/^[A-Za-z0-9]{6,20}$/, "Invalid ID number"),
        licence: z.string().max(30).optional(),
        vehicleType: z.enum(["BICYCLE", "SCOOTER", "MOTORCYCLE", "ON_FOOT"]),
        vehicleNumber: z.string().max(20).optional(),
        emergency: z.string(),
        upi: z.string().regex(/^[\w.\-]{2,}@[a-zA-Z]{2,}$/, "Invalid UPI ID").optional(),
      })
      .parse({
        fullName: fdString(fd, "fullName"),
        address: fdString(fd, "address"),
        idType: fdString(fd, "idType"),
        idNumber: fdString(fd, "idNumber")?.replace(/\s/g, ""),
        licence: fdString(fd, "licence"),
        vehicleType: fdString(fd, "vehicleType"),
        vehicleNumber: fdString(fd, "vehicleNumber")?.toUpperCase(),
        emergency: fdString(fd, "emergency") ?? "",
        upi: fdString(fd, "upi"),
      });
    const emergency = normalizeIndianMobile(d.emergency);
    if (!emergency) return { ok: false, error: "Invalid emergency contact number / अमान्य आपातकालीन नंबर" };
    if (emergency === user.phone) return { ok: false, error: "Emergency contact must be a different number / आपातकालीन नंबर अलग होना चाहिए" };
    if ((d.vehicleType === "SCOOTER" || d.vehicleType === "MOTORCYCLE") && !d.licence) return { ok: false, error: "Driving licence is required for motor vehicles / मोटर वाहन के लिए ड्राइविंग लाइसेंस ज़रूरी" };
    const idDoc = fdFile(fd, "idDoc");
    if (!idDoc) return { ok: false, error: "Upload your ID document / पहचान पत्र अपलोड करें" };
    const town = await getDefaultTown();
    if (!town) throw new OrderError("not_found");
    const idKey = (await saveUpload(idDoc, "priv", true)).key;
    const photo = fdFile(fd, "photo");
    const photoKey = photo ? (await saveUpload(photo, "priv")).key : null;

    const rider = await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { role: "DELIVERY", name: user.name ?? d.fullName } });
      const rider = await tx.deliveryProfile.create({
        data: {
          userId: user.id,
          townId: town.id,
          fullName: d.fullName,
          address: d.address,
          idType: d.idType,
          idNumberMasked: `XXXX${d.idNumber.slice(-4)}`,
          idDocKey: idKey,
          photoKey,
          drivingLicenceNo: d.licence,
          vehicleType: d.vehicleType,
          vehicleNumber: d.vehicleNumber,
          emergencyContact: emergency,
          upiId: d.upi,
        },
      });
      await audit({ actorId: user.id, actorRole: "DELIVERY", action: "rider.register", entity: "delivery_profile", entityId: rider.id }, tx);
      return rider;
    });
    await refreshSessionRole(user.sessionId, user.id, "DELIVERY");
    await notifyAdmins("rider.registered", `New delivery partner: ${rider.fullName}`, d.vehicleType, `/admin/delivery/${rider.id}`);
    return { ok: true, redirect: "/delivery" };
  });
}

export async function toggleOnline(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { rider } = await assertRider();
    if (rider.verificationStatus !== "VERIFIED" || !rider.active) return { ok: false, error: "Your profile is not verified yet / प्रोफ़ाइल सत्यापित नहीं है" };
    const online = fd.get("online") === "1";
    const lat = Number(fdString(fd, "lat"));
    const lng = Number(fdString(fd, "lng"));
    const loc = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? { lastLat: lat, lastLng: lng, lastSeenAt: new Date() } : {};
    await db.deliveryProfile.update({ where: { id: rider.id }, data: { isOnline: online, ...(online ? loc : {}) } });
    revalidatePath("/delivery");
    return { ok: true };
  });
}

export async function respondOffer(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertRider();
    const assignmentId = fdString(fd, "assignmentId")!;
    const accept = fd.get("accept") === "1";
    await riderRespond(assignmentId, user.id, accept, fdString(fd, "reason")?.slice(0, 120));
    const a = await db.deliveryAssignment.findUnique({ where: { id: assignmentId } });
    revalidatePath("/delivery");
    revalidatePath("/orders");
    return { ok: true, redirect: accept && a ? `/delivery/assignments/${a.orderId}` : undefined };
  });
}

const FAIL_REASONS: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: "Customer not available",
  WRONG_ADDRESS: "Address not found",
  REFUSED: "Customer refused the order",
  OTHER: "Delivery failed",
};

export async function riderStep(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertRider();
    const orderId = fdString(fd, "orderId")!;
    const op = fdString(fd, "op");
    if (op === "pickup") await confirmPickup(orderId, user.id);
    else if (op === "start") await startDelivery(orderId, user.id);
    else if (op === "fail") {
      const code = fdString(fd, "reason") ?? "OTHER";
      const note = fdString(fd, "note")?.slice(0, 200);
      await failDelivery(orderId, user.id, [FAIL_REASONS[code] ?? FAIL_REASONS.OTHER, note].filter(Boolean).join(" — "));
    } else throw new OrderError("invalid_transition");
    revalidatePath(`/delivery/assignments/${orderId}`);
    revalidatePath("/orders");
    return { ok: true };
  });
}

export async function completeDeliveryAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertRider();
    const orderId = fdString(fd, "orderId")!;
    const otp = (fdString(fd, "otp") ?? "").replace(/\D/g, "");
    if (!/^\d{4,6}$/.test(otp)) throw new OrderError("otp_invalid");
    const photo = fdFile(fd, "proof");
    let proofKey: string | null = null;
    if (photo) {
      try {
        proofKey = (await saveUpload(photo, "priv")).key;
      } catch (e) {
        // Delivery OTP is the source of truth — never block completion on a camera photo.
        console.error("[delivery] proof photo skipped", e);
      }
    }
    await completeDelivery(orderId, user.id, otp, fd.get("codCollected") === "on", proofKey);
    revalidatePath("/delivery");
    revalidatePath("/orders");
    revalidatePath(`/delivery/assignments/${orderId}`);
    return { ok: true, message: "✅", redirect: "/delivery?done=1" };
  });
}
