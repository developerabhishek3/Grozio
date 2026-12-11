import type { Lang } from "@/lib/i18n";

const DAYS: [string, string, string][] = [
  ["mon", "Mon", "सोम"],
  ["tue", "Tue", "मंगल"],
  ["wed", "Wed", "बुध"],
  ["thu", "Thu", "गुरु"],
  ["fri", "Fri", "शुक्र"],
  ["sat", "Sat", "शनि"],
  ["sun", "Sun", "रवि"],
];

/** Weekly opening-hours inputs; parsed server-side by `hoursFromForm`. */
export function HoursFields({ hours, lang }: { hours?: unknown; lang: Lang }) {
  const h = (hours ?? {}) as Record<string, [string, string][]>;
  const isNew = !hours;
  return (
    <div className="space-y-1.5">
      {DAYS.map(([d, en, hi]) => {
        const r = h[d]?.[0];
        const closed = !isNew && !r;
        return (
          <div key={d} className="flex items-center gap-2 text-sm">
            <span className="w-12 font-semibold">{lang === "hi" ? hi : en}</span>
            <input type="time" name={`h_${d}_open`} defaultValue={r?.[0] ?? "08:00"} className="rounded border px-2 py-1" />
            <span>–</span>
            <input type="time" name={`h_${d}_close`} defaultValue={r?.[1] ?? "21:00"} className="rounded border px-2 py-1" />
            <label className="flex items-center gap-1 text-xs text-gray-600">
              <input type="checkbox" name={`h_${d}_closed`} defaultChecked={closed} /> {lang === "hi" ? "बंद" : "Closed"}
            </label>
          </div>
        );
      })}
    </div>
  );
}
