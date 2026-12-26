/** Local test helper: process an order through the subadmin portal. */
let session;

export async function getTestSubadmin(db, login) {
  if (!session) {
    const phone = "919000000089";
    const existing = await db.user.findUnique({ where: { phone } });
    if (existing && existing.role !== "SUBADMIN") throw new Error(`Test phone ${phone} is already used by ${existing.role}`);
    if (!existing) await db.user.create({ data: { phone, name: "Test Subadmin", role: "SUBADMIN" } });
    session = await login(phone.slice(2), "Test Subadmin");
  }
  return session;
}

export async function processAsSubadmin({ db, login, action, page }, orderId, op, extra = {}) {
  const subadmin = await getTestSubadmin(db, login);
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
  const path = `/subadmin/orders/${orderId}`;
  // Unpaid orders are not shown in the subadmin queue; use the queue to load the action.
  await page(order.status === "PENDING_PAYMENT" ? "/subadmin/vendors" : path, subadmin.cookie);
  if (order.status === "PENDING_PAYMENT") await page("/subadmin", subadmin.cookie);
  return action("subadminOrderAction", { orderId, op, from: order.status, ...extra }, subadmin.cookie, "/subadmin");
}
