import "server-only";
import type { Role, User } from "@prisma/client";
import { db } from "@/lib/db";
import { prodTestAccount } from "@/lib/local-otp";

/** Keep the four production test phones on the roles the owner asked for. */
export async function applyProdTestAccount(user: User): Promise<User> {
  if (process.env.NODE_ENV !== "production") return user;
  const account = prodTestAccount(user.phone);
  if (!account) return user;

  const nextName = account.role === "CUSTOMER" ? user.name ?? account.name : account.name;
  const updated =
    user.role === account.role && user.name === nextName
      ? user
      : await db.user.update({
          where: { id: user.id },
          data: { role: account.role as Role, name: nextName },
        });

  if (account.role === "DELIVERY") await ensureTestRider(updated);
  return updated;
}

async function ensureTestRider(user: User) {
  const town = await db.town.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } });
  if (!town) return;
  const fullName = user.name ?? "Test Rider";
  await db.deliveryProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      townId: town.id,
      fullName,
      address: "Niwari",
      idType: "AADHAAR",
      idNumberMasked: "XXXX0000",
      vehicleType: "SCOOTER",
      emergencyContact: "919000000003",
      verificationStatus: "VERIFIED",
      active: true,
    },
    update: { verificationStatus: "VERIFIED", active: true, fullName },
  });
}
