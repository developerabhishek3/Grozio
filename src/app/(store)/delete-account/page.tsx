import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Delete account" };

export default async function DeleteAccountPage() {
  const { lang } = await getT();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={pick(lang, "Delete your DwaarTak account", "अपना द्वार तक खाता हटाएँ")} />
      <Card className="space-y-3 p-4 text-sm leading-6">
        <p>
          {pick(
            lang,
            "You can delete your DwaarTak account from the Android app: Account → Delete account. Deletion signs you out, removes saved addresses and device notifications, and blocks the login. Order and payment records stay for accounting and legal reasons.",
            "आप Android ऐप में खाता → खाता हटाएँ से अपना द्वार तक खाता हटा सकते हैं। हटाने पर आप लॉग आउट हो जाते हैं, सेव पते और डिवाइस नोटिफिकेशन हट जाते हैं, और लॉगिन बंद हो जाता है। ऑर्डर और भुगतान रिकॉर्ड लेखांकन व कानूनी कारणों से रहते हैं।",
          )}
        </p>
        <p>
          {pick(
            lang,
            "If you cannot open the app, email dwaartak@gmail.com or WhatsApp +91 91836 33101 from your registered number and ask us to delete the account.",
            "अगर ऐप नहीं खुल रहा है, तो रजिस्टर्ड नंबर से dwaartak@gmail.com पर ईमेल या +91 91836 33101 पर WhatsApp करके खाता हटाने को कहें।",
          )}
        </p>
        <p>
          <Link href="/privacy" className="font-semibold text-brand-green">
            {pick(lang, "Privacy policy", "गोपनीयता नीति")}
          </Link>
        </p>
      </Card>
    </div>
  );
}
