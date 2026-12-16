"use client";

import { useState } from "react";
import { publicUrl } from "@/lib/media";

/** Catalogue photo with emoji fallback when URL is missing or fails to load (e.g. wiped /tmp uploads). */
export function StoreImage({
  url,
  name,
  icon = "🛍️",
  className = "h-28",
  imgClassName,
}: {
  url: string | null | undefined;
  name: string;
  icon?: string;
  className?: string;
  imgClassName?: string;
}) {
  const src = publicUrl(url);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex w-full items-center justify-center rounded-lg bg-gradient-to-br from-yellow-50 to-green-50 text-4xl`}
        aria-hidden
      >
        {icon}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={imgClassName ?? `${className} w-full rounded-lg bg-gray-100 object-cover`}
    />
  );
}
