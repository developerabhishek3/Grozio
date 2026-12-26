/** One-time release of the Niwari delivery zones and updated restaurant menus. */
import { PrismaClient } from "@prisma/client";

const KEY = "release.20261226.niwari";
const db = new PrismaClient();

async function main() {
  if (await db.setting.findUnique({ where: { key: KEY } })) {
    console.log("Niwari release already applied.");
    return;
  }
  const town = await db.town.findFirst({ where: { name: "Niwari" } });
  if (!town) throw new Error("Niwari town missing");

  const deepak = await db.user.findUnique({ where: { phone: "919098702614" } });
  if (deepak && (deepak.role !== "VENDOR" || deepak.name !== "Deepak Dhaba")) {
    throw new Error("Deepak Dhaba phone is already used by another account");
  }

  process.env.DWAARTAK_CATALOGUE_RELEASE = "20261226";
  const { replaceNiwariZones } = await import("./seed-zones-niwari");
  const { seedPrintedMenus } = await import("./seed-printed-menus");
  const { seedChopati } = await import("./seed-chopati-niwari");

  await replaceNiwariZones(db, town.id, { activate: true });
  await seedPrintedMenus(db);
  await seedChopati(db);

  const policy = await db.setting.findUnique({ where: { key: "orders" } });
  if (policy && policy.value && typeof policy.value === "object" && !Array.isArray(policy.value)) {
    const value = { ...policy.value };
    if (value.cancellationPolicy === "Orders can be cancelled free of charge until the shop accepts them. After acceptance, cancellation requests are reviewed. Orders cannot be cancelled after pickup.") {
      value.cancellationPolicy = "Orders can be cancelled free of charge until DwaarTak accepts them. After acceptance, cancellation requests are reviewed. Orders cannot be cancelled after pickup.";
    }
    if (value.cancellationPolicyHi === "दुकान द्वारा स्वीकार किए जाने तक ऑर्डर मुफ्त में रद्द किया जा सकता है। स्वीकार होने के बाद रद्द करने के अनुरोध की समीक्षा की जाती है। पिकअप के बाद ऑर्डर रद्द नहीं किया जा सकता।") {
      value.cancellationPolicyHi = "DwaarTak द्वारा स्वीकार किए जाने तक ऑर्डर मुफ्त में रद्द किया जा सकता है। स्वीकार होने के बाद रद्द करने के अनुरोध की समीक्षा की जाती है। पिकअप के बाद ऑर्डर रद्द नहीं किया जा सकता।";
    }
    await db.setting.update({ where: { key: "orders" }, data: { value } });
  }

  await db.setting.create({ data: { key: KEY, value: { appliedAt: new Date().toISOString() } } });
  console.log("Niwari release applied.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
