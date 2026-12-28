"use client";

import { useState } from "react";
import { formatPaise } from "@/lib/money";
import { useI18n } from "@/components/providers";
import { AddToCart, type ShopRef, type VariantRef } from "./client-bits";

export function QuantityCard({
  shop,
  variants,
  initialId,
  disabled,
}: {
  shop: ShopRef;
  variants: VariantRef[];
  initialId: string;
  disabled: boolean;
}) {
  const { lang, t } = useI18n();
  const [selected, setSelected] = useState(initialId);
  const v = variants.find((item) => item.variantId === selected) ?? variants[0]!;
  const off = v.mrpPaise && v.mrpPaise > v.pricePaise
    ? Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100)
    : 0;

  return (
    <div className="mt-auto pt-2">
      <div className="quantity-select relative mb-2 flex h-11 items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 text-brand-ink transition-colors hover:border-brand-green/60">
        <span aria-hidden="true" className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {v.label === `${formatPaise(v.pricePaise)} packet`
            ? (lang === "hi" ? "1 पैकेट" : "1 packet")
            : v.label}
          <span className="quantity-select-price"> — {formatPaise(v.pricePaise)}</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none h-4 w-4 shrink-0 text-gray-500"
        >
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      <select
        aria-label={`${lang === "hi" ? "मात्रा चुनें" : "Choose quantity"}: ${lang === "hi" && v.nameHi ? v.nameHi : v.name}`}
        value={v.variantId}
        onChange={(e) => setSelected(e.target.value)}
        className="absolute inset-0 h-full w-full min-w-0 cursor-pointer appearance-none rounded-lg opacity-0"
      >
        {variants.map((item) => (
          <option key={item.variantId} value={item.variantId}>
            {item.label === `${formatPaise(item.pricePaise)} packet`
              ? `${lang === "hi" ? "1 पैकेट" : "1 packet"} — ${formatPaise(item.pricePaise)}`
              : `${item.label} — ${formatPaise(item.pricePaise)}`}{item.stock <= 0 ? ` (${t("product.outOfStock")})` : ""}
          </option>
        ))}
      </select>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-1">
        <div className="leading-tight">
          <div className="text-sm font-bold">{formatPaise(v.pricePaise)}</div>
          {off > 0 && <div className="text-[11px] text-gray-400 line-through">{formatPaise(v.mrpPaise)}</div>}
        </div>
        <AddToCart key={v.variantId} disabled={disabled} shop={shop} variant={v} />
      </div>
    </div>
  );
}
