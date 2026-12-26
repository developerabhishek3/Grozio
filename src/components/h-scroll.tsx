"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/components/ui";

/** Horizontal chip/banner row: native pan, and a swipe does not fire the link underneath. */
export function HScroll({ className, children }: { className?: string; children: ReactNode }) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    origin.current = { x: e.clientX, y: e.clientY };
    dragged.current = false;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!origin.current) return;
    if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 10) dragged.current = true;
  };
  const end = () => {
    origin.current = null;
  };

  return (
    <div
      className={cn("scroll-x", className)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={() => {
        dragged.current = false;
        end();
      }}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        e.preventDefault();
        e.stopPropagation();
        dragged.current = false;
      }}
    >
      {children}
    </div>
  );
}
