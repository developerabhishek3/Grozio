import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { formatDateTime } from "@/lib/time";
import { getSettings } from "@/server/settings";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, Input, PageHeader, Select, Textarea, cn } from "@/components/ui";
import { createTicket, replyTicket } from "@/app/actions/customer";

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/account/support");
  const [{ t, lang }, settings] = await Promise.all([getT(), getSettings()]);
  const tickets = await db.supportTicket.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { messages: { orderBy: { createdAt: "asc" } }, order: { select: { orderNo: true } } },
  });
  const open = tickets.find((x) => x.id === sp.ticket);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("support.title")} />
      <div className="flex flex-wrap gap-2">
        {settings.brand.supportPhone && (
          <a href={`tel:+${settings.brand.supportPhone}`} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">
            📞 {t("support.callUs")}
          </a>
        )}
        {settings.brand.whatsappNumber && (
          <a href={`https://wa.me/${settings.brand.whatsappNumber}`} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">
            💬 {t("support.whatsappUs")}
          </a>
        )}
        {settings.brand.supportEmail && (
          <a href={`mailto:${settings.brand.supportEmail}`} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">
            ✉️ {settings.brand.supportEmail}
          </a>
        )}
        <Link href="/faq" className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">
          ❓ {t("support.faq")}
        </Link>
      </div>

      {open ? (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">{open.subject}</h2>
            <Badge tone={open.status === "RESOLVED" ? "green" : "yellow"}>{t(`ticket.${open.status}`)}</Badge>
          </div>
          <div className="mt-3 space-y-2">
            {open.messages.map((m) => (
              <div key={m.id} className={cn("max-w-[85%] rounded-xl px-3 py-2 text-sm", m.fromStaff ? "bg-green-50" : "ml-auto bg-gray-100")}>
                <div className="whitespace-pre-line">{m.body}</div>
                <div className="mt-1 text-[10px] text-gray-500">{formatDateTime(m.createdAt, lang)}</div>
              </div>
            ))}
          </div>
          <ActionForm action={replyTicket} resetOnSuccess submitLabel={t("support.reply")} className="mt-3 space-y-2">
            <input type="hidden" name="ticketId" value={open.id} />
            <Textarea name="body" required maxLength={2000} />
          </ActionForm>
          <Link href="/account/support" className="mt-3 inline-block text-sm font-semibold text-brand-green">
            ← {t("support.myTickets")}
          </Link>
        </Card>
      ) : (
        <>
          <Card className="p-4">
            <h2 className="mb-3 font-bold">{t("support.newTicket")}</h2>
            <ActionForm action={createTicket} submitLabel={t("common.submit")} className="space-y-3">
              <Field label={t("support.subject")} required>
                <Input name="subject" required minLength={3} maxLength={120} />
              </Field>
              <Field label={t("support.against")}>
                <Select name="against">
                  {(["PLATFORM", "SHOP", "RIDER", "PAYMENT"] as const).map((a) => (
                    <option key={a} value={a}>
                      {t(`support.against.${a}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("support.message")} required>
                <Textarea name="message" required minLength={5} maxLength={2000} />
              </Field>
            </ActionForm>
          </Card>
          <h2 className="font-bold">{t("support.myTickets")}</h2>
          {tickets.length === 0 && <p className="text-sm text-gray-500">{t("common.none")}</p>}
          {tickets.map((x) => (
            <Link key={x.id} href={`/account/support?ticket=${x.id}`} className="flex items-center justify-between rounded-xl border bg-white p-3 text-sm">
              <span>
                <b>{x.subject}</b> {x.order && <span className="text-gray-500">· #{x.order.orderNo}</span>}
                <span className="block text-xs text-gray-500">{formatDateTime(x.updatedAt, lang)}</span>
              </span>
              <Badge tone={x.status === "RESOLVED" || x.status === "CLOSED" ? "green" : "yellow"}>{t(`ticket.${x.status}`)}</Badge>
            </Link>
          ))}
        </>
      )}
    </div>
  );
}
