import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import {
  mobileCategories,
  mobileCategory,
  mobileFood,
  mobileHome,
  mobileOffers,
  mobileProduct,
  mobileSearch,
  mobileShopBySlug,
  mobileShops,
} from "@/server/mobile/catalog";
import {
  mobileAddresses,
  mobileCancelOrder,
  mobileCreateTicket,
  mobileDeleteAddress,
  mobileMe,
  mobileOrder,
  mobileOrders,
  mobileReplyTicket,
  mobileReview,
  mobileSaveAddress,
  mobileTickets,
  mobileUpdateProfile,
  mobileDeleteAccount,
} from "@/server/mobile/account";
import {
  mobileOpsAction,
  mobileOpsHome,
  mobileRiderAction,
  mobileRiderAssignment,
  mobileRiderHome,
  mobileOpsShopOpen,
  mobileOpsShops,
  mobileVendorAction,
  mobileVendorHome,
} from "@/server/mobile/staff";
import { mobileRegisterPush, mobileTestPush, mobileUnregisterPush } from "@/server/mobile/push";

type Ctx = { params: Promise<{ path: string[] }> };

type MaybeStatus = { error?: string; status?: number };

function send(result: unknown) {
  const r = result as MaybeStatus;
  if (r && typeof r === "object" && typeof r.status === "number" && r.error) {
    return NextResponse.json({ error: r.error }, { status: r.status });
  }
  return result;
}

async function jsonBody(req: Request) {
  return req.json().catch(() => ({}));
}

export async function GET(req: Request, ctx: Ctx) {
  return handle(async () => {
    const path = (await ctx.params).path ?? [];
    const url = new URL(req.url);
    const q = url.searchParams;
    const [a, b, c] = path;

    if (path.length === 1 && a === "home") return send(await mobileHome());
    if (path.length === 1 && a === "shops") return send(await mobileShops());
    if (path.length === 2 && a === "shops" && b) return send(await mobileShopBySlug(b, q.get("q") ?? undefined, q.get("cat") ?? undefined));
    if (path.length === 2 && a === "products" && b) return send(await mobileProduct(b));
    if (path.length === 1 && a === "search") return send(await mobileSearch(q.get("q") ?? "", q.get("categoryId") ?? undefined));
    if (path.length === 1 && a === "categories") return send(await mobileCategories());
    if (path.length === 2 && a === "categories" && b) return send(await mobileCategory(b, q.get("shop") ?? undefined));
    if (path.length === 1 && a === "food") return send(await mobileFood());
    if (path.length === 1 && a === "offers") return send(await mobileOffers());
    if (path.length === 1 && a === "me") return send(await mobileMe());
    if (path.length === 1 && a === "addresses") return send(await mobileAddresses());
    if (path.length === 1 && a === "orders") return send(await mobileOrders(Number(q.get("page") ?? 1) || 1));
    if (path.length === 2 && a === "orders" && b) return send(await mobileOrder(b));
    if (path.length === 1 && a === "tickets") return send(await mobileTickets());
    if (path.length === 1 && a === "vendor") return send(await mobileVendorHome());
    if (path.length === 1 && a === "rider") return send(await mobileRiderHome());
    if (path.length === 3 && a === "rider" && b === "assignments" && c) return send(await mobileRiderAssignment(c));
    if (path.length === 1 && a === "ops") return send(await mobileOpsHome(q.get("tab") ?? "new", Number(q.get("page") ?? 1) || 1));
    if (path.length === 2 && a === "ops" && b === "shops") return send(await mobileOpsShops());
    void c;
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  });
}

export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const path = (await ctx.params).path ?? [];
    const [a, b, c] = path;
    const body = await jsonBody(req);

    if (path.length === 1 && a === "addresses") return send(await mobileSaveAddress(body));
    if (path.length === 1 && a === "tickets") return send(await mobileCreateTicket(body));
    if (path.length === 3 && a === "tickets" && c === "reply" && b) return send(await mobileReplyTicket(b, body));
    if (path.length === 3 && a === "orders" && c === "cancel" && b) return send(await mobileCancelOrder(b, typeof body.reason === "string" ? body.reason : undefined));
    if (path.length === 3 && a === "orders" && c === "review" && b) return send(await mobileReview(b, body));
    if (path.length === 2 && a === "vendor" && b === "action") return send(await mobileVendorAction(body));
    if (path.length === 2 && a === "rider" && b === "action") return send(await mobileRiderAction(body));
    if (path.length === 2 && a === "ops" && b === "action") return send(await mobileOpsAction(body));
    if (path.length === 2 && a === "ops" && b === "shop-open") return send(await mobileOpsShopOpen(body));
    if (path.length === 2 && a === "push" && b === "register") return send(await mobileRegisterPush(body));
    if (path.length === 2 && a === "push" && b === "unregister") return send(await mobileUnregisterPush(body));
    if (path.length === 2 && a === "push" && b === "test") return send(await mobileTestPush());
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const path = (await ctx.params).path ?? [];
    const [a, b] = path;
    const body = await jsonBody(req);
    if (path.length === 1 && a === "me") return send(await mobileUpdateProfile(body));
    if (path.length === 2 && a === "addresses" && b) return send(await mobileSaveAddress(body, b));
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const path = (await ctx.params).path ?? [];
    const [a, b] = path;
    if (path.length === 2 && a === "addresses" && b) return send(await mobileDeleteAddress(b));
    if (path.length === 1 && a === "me") return send(await mobileDeleteAccount());
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  });
}
