import { readFile } from "node:fs/promises";
import path from "node:path";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Image credits" };

type Credit = { file: string; title: string; source: string; license: string; author: string };

export default async function CreditsPage() {
  const { t } = await getT();
  const credits: Credit[] = JSON.parse(await readFile(path.join(process.cwd(), "public/images/credits.json"), "utf8"));
  return (
    <div className="mx-auto max-w-3xl rounded-2xl bg-white p-5">
      <h1 className="text-2xl font-black">{t("page.credits")}</h1>
      <p className="mt-1 text-sm text-gray-600">{t("page.creditsIntro")}</p>
      <ul className="mt-4 divide-y">
        {credits.map((c) => (
          <li key={c.file} className="flex items-center gap-3 py-2 text-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.file} alt="" className="h-12 w-12 rounded bg-gray-50 object-contain" loading="lazy" />
            <div className="min-w-0">
              <a href={c.source} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-green hover:underline">
                {c.title}
              </a>
              <div className="text-xs text-gray-500">
                {c.author} · {c.license}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
