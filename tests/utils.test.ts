import { describe, expect, it } from "vitest";
import { normalizeIndianMobile } from "@/lib/phone";
import { bpsOf, formatPaise, inclusiveTax, rupeesToPaise } from "@/lib/money";
import { parseSection, SETTINGS_FORM } from "@/server/settings-form";
import { csvEscape, hoursFromForm, parseCsv } from "@/server/vendor";
import { makeT } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";
import { hi } from "@/lib/i18n/hi";
import { dedupeProductsByName, everydayStapleScore, normalizeProductNameKey, pickEverydayStaples } from "@/lib/catalogue";

describe("phone", () => {
  it("normalises Indian mobiles and rejects junk", () => {
    expect(normalizeIndianMobile("98765 43210")).toBe("919876543210");
    expect(normalizeIndianMobile("+91-98765-43210")).toBe("919876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("919876543210");
    expect(normalizeIndianMobile("12345")).toBeNull();
    expect(normalizeIndianMobile("5876543210")).toBeNull();
  });
});

describe("money", () => {
  it("works in integer paise", () => {
    expect(rupeesToPaise("12.34")).toBe(1234);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(bpsOf(10000, 800)).toBe(800);
    expect(inclusiveTax(10500, 500)).toBe(500);
    expect(formatPaise(123456)).toContain("1,234.56");
    expect(formatPaise(-0)).toBe(formatPaise(0));
    expect(formatPaise(-0)).not.toMatch(/-/);
  });
});

describe("csv", () => {
  it("parses quoted fields and neutralises formulas on export", () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
    ]);
    expect(csvEscape("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvEscape(-12.5)).toBe("-12.5");
  });
});

describe("forms", () => {
  it("parses opening hours with closed days", () => {
    const fd = new FormData();
    fd.set("h_mon_open", "08:00");
    fd.set("h_mon_close", "21:00");
    fd.set("h_tue_open", "08:00");
    fd.set("h_tue_close", "21:00");
    fd.set("h_tue_closed", "on");
    const h = hoursFromForm(fd);
    expect(h.mon).toEqual([["08:00", "21:00"]]);
    expect(h.tue).toEqual([]);
    expect(h.sun).toEqual([]);
  });

  it("parses delivery settings including slabs", () => {
    const fd = new FormData();
    fd.set("mode", "DISTANCE");
    fd.set("flatFeePaise", "20");
    fd.set("slabs", "4=20\n2=15");
    fd.set("maxDistanceKm", "6");
    fd.set("freeDeliveryAbovePaise", "");
    fd.set("freeDeliveryCampaignUntil", "");
    fd.set("riderBasePayPaise", "20");
    fd.set("riderPerKmPaise", "3");
    fd.set("avgSpeedKmph", "18");
    const out = parseSection(SETTINGS_FORM.delivery.fields, fd);
    expect(out.slabs).toEqual([
      { uptoKm: 2, feePaise: 1500 },
      { uptoKm: 4, feePaise: 2000 },
    ]);
    expect(out.freeDeliveryAbovePaise).toBeNull();
    expect(out.riderPerKmPaise).toBe(300);
  });
});

describe("i18n", () => {
  it("has a Hindi translation for every English key", () => {
    const missing = Object.keys(en).filter((k) => !(k in hi) || typeof (hi as Record<string, string>)[k] !== "string");
    expect(missing).toEqual([]);
    expect(makeT("hi")("common.save")).not.toBe(makeT("en")("common.save"));
  });
});

describe("catalogue dedupe", () => {
  it("normalizes shop tags and pack sizes", () => {
    expect(normalizeProductNameKey("Nimbu Pani (Dhaba)")).toBe("nimbu pani");
    expect(normalizeProductNameKey("Thums Up 750 ml")).toBe("thums up");
    expect(normalizeProductNameKey("Sweet Lassi (Bikaner)")).toBe("sweet lassi");
    expect(normalizeProductNameKey("Tea")).toBe("tata tea gold");
  });

  it("keeps one card per normalized name and prefers the fuller title", () => {
    const products = [
      { name: "Nimbu Pani", shopId: "a", variants: [{ pricePaise: 2000 }] },
      { name: "Nimbu Pani (Dhaba)", shopId: "b", variants: [{ pricePaise: 2000 }] },
      { name: "Tea", shopId: "a", variants: [{ pricePaise: 15500 }] },
      { name: "Tata Tea Gold 250 g", shopId: "c", variants: [{ pricePaise: 16000 }] },
      { name: "Thums Up", shopId: "a", variants: [{ pricePaise: 4000 }] },
      { name: "Thums Up 750 ml", shopId: "c", variants: [{ pricePaise: 4000 }] },
    ];
    const kept = dedupeProductsByName(products).map((p) => p.name);
    expect(kept).toEqual(["Nimbu Pani", "Tata Tea Gold 250 g", "Thums Up 750 ml"]);
  });

  it("ranks everyday staples ahead of novelty grocery for home rails", () => {
    expect(everydayStapleScore("Aashirvaad Atta 5 kg")).toBeGreaterThan(everydayStapleScore("Candle Pack"));
    const picked = pickEverydayStaples(
      [
        { id: "1", name: "Candle Pack", shopId: "a", soldCount: 0, variants: [{ pricePaise: 5000 }] },
        { id: "2", name: "Amul Milk 1 L", shopId: "a", soldCount: 0, variants: [{ pricePaise: 6400 }] },
        { id: "3", name: "Aashirvaad Atta 5 kg", shopId: "a", soldCount: 0, variants: [{ pricePaise: 28000 }] },
        { id: "4", name: "Clinic Plus Shampoo 180 ml", shopId: "a", soldCount: 0, variants: [{ pricePaise: 12000 }] },
      ],
      2,
    ).map((p) => p.name);
    expect(picked).toEqual(["Aashirvaad Atta 5 kg", "Amul Milk 1 L"]);
  });
});
