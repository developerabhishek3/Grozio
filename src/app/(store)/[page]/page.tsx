import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { pick, type DictKey } from "@/lib/i18n";
import { displayPhone } from "@/lib/phone";
import { getSettings } from "@/server/settings";
import { Card, PageHeader } from "@/components/ui";

// Public, SEO-friendly static pages. Policy text is editable from Super Admin → Settings.
const PAGES = {
  about: { title: "page.about", field: "about" },
  terms: { title: "page.terms", field: "terms" },
  privacy: { title: "page.privacy", field: "privacy" },
  "refund-policy": { title: "page.refund", field: "refund" },
  contact: { title: "page.contact", field: null },
  faq: { title: "page.faq", field: null },
  help: { title: "nav.help", field: null },
} as const;

type Slug = keyof typeof PAGES;

export function generateStaticParams() {
  return Object.keys(PAGES).map((page) => ({ page }));
}

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const { t } = await getT();
  const p = PAGES[page as Slug];
  if (!p) return {};
  const descriptions: Record<Slug, string> = {
    about: "Learn about DwaarTak, the home delivery service for food, sweets and groceries in Niwari.",
    terms: "Read the terms and conditions for using DwaarTak.",
    privacy: "Read how DwaarTak collects, uses and protects your personal information.",
    "refund-policy": "Read DwaarTak's cancellation and refund policy.",
    contact: "Contact DwaarTak for help with orders and home delivery in Niwari.",
    faq: "Find answers about DwaarTak delivery areas, payments, orders and refunds in Niwari.",
    help: "Get help with your DwaarTak orders and account.",
  };
  return pageMetadata({ title: t(p.title as DictKey), description: descriptions[page as Slug], path: `/${page}` });
}

export default async function StaticPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const p = PAGES[page as Slug];
  if (!p) notFound();
  const [{ t, lang }, s] = await Promise.all([getT(), getSettings()]);

  let body: React.ReactNode;
  if (p.field) {
    const en = s.policies[p.field];
    const hi = s.policies[`${p.field}Hi` as keyof typeof s.policies];
    body = <div className="whitespace-pre-line leading-relaxed">{pick(lang, en, hi)}</div>;
    if (page === "refund-policy") {
      body = (
        <>
          {body}
          <h2 className="mt-6 font-bold">{lang === "hi" ? "रद्दीकरण नीति" : "Cancellation policy"}</h2>
          <p className="mt-1 whitespace-pre-line">{pick(lang, s.orders.cancellationPolicy, s.orders.cancellationPolicyHi)}</p>
        </>
      );
    }
  } else if (page === "faq" || page === "help") {
    body = (
      <div className="space-y-2">
        {([1, 2, 3, 4, 5] as const).map((n) => (
          <details key={n} className="rounded-lg border p-3">
            <summary className="cursor-pointer font-semibold">{t(`faq.q${n}`)}</summary>
            <p className="mt-2 text-sm text-gray-700">{t(`faq.a${n}`)}</p>
          </details>
        ))}
        {page === "help" && (
          <Link href="/account/support" className="mt-3 inline-block font-semibold text-brand-green">
            {t("support.newTicket")} →
          </Link>
        )}
      </div>
    );
  } else {
    body = (
      <ul className="space-y-2">
        {s.brand.supportPhone && (
          <li>
            📞 <a href={`tel:+${s.brand.supportPhone}`}>{displayPhone(s.brand.supportPhone)}</a>
          </li>
        )}
        {s.brand.whatsappNumber && (
          <li>
            💬 <a href={`https://wa.me/${s.brand.whatsappNumber}`}>WhatsApp {displayPhone(s.brand.whatsappNumber)}</a>
          </li>
        )}
        <li>
          ✉️ <a href={`mailto:${s.brand.supportEmail}`}>{s.brand.supportEmail}</a>
        </li>
        {s.brand.grievanceOfficer && <li>Grievance officer: {s.brand.grievanceOfficer}</li>}
        <li>
          🕘 {s.operations.openTime} – {s.operations.closeTime}
        </li>
        <li>
          <Link href="/account/support" className="font-semibold text-brand-green">
            {t("support.newTicket")} →
          </Link>
        </li>
      </ul>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t(p.title as DictKey)} />
      <Card className="p-5 text-sm md:text-base">{body}</Card>
    </div>
  );
}
