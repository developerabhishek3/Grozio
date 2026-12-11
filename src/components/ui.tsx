import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

const btnVariants = {
  primary: "bg-brand-green text-white hover:bg-brand-green-dark disabled:bg-gray-300",
  secondary: "bg-white text-brand-ink border border-gray-300 hover:bg-gray-50 disabled:opacity-50",
  yellow: "bg-brand-yellow text-brand-ink hover:bg-brand-yellow-dark disabled:opacity-50",
  danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-gray-300",
  ghost: "text-brand-green hover:bg-green-50 disabled:opacity-50",
  outline: "border border-brand-green text-brand-green bg-white hover:bg-green-50 disabled:opacity-50",
};
const btnSizes = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base" };

export type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof btnVariants; size?: keyof typeof btnSizes };

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return (
    <button
      className={cn("inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed", btnVariants[variant], btnSizes[size], className)}
      {...props}
    />
  );
}

export function LinkButton({ href, variant = "primary", size = "md", className, children }: { href: string; variant?: keyof typeof btnVariants; size?: keyof typeof btnSizes; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cn("inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors", btnVariants[variant], btnSizes[size], className)}>
      {children}
    </Link>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl border border-gray-200 bg-white", className)} {...props} />;
}

const badgeTones = {
  gray: "bg-gray-100 text-gray-700",
  green: "bg-green-100 text-green-800",
  yellow: "bg-yellow-100 text-yellow-800",
  red: "bg-red-100 text-red-700",
  blue: "bg-blue-100 text-blue-800",
  purple: "bg-purple-100 text-purple-800",
};
export function Badge({ tone = "gray", children, className }: { tone?: keyof typeof badgeTones; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", badgeTones[tone], className)}>{children}</span>;
}

export function Field({ label, hint, children, required, className }: { label: string; hint?: string; children: ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-sm font-medium text-gray-700">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

const inputCls = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base outline-none focus:border-brand-green focus:ring-2 focus:ring-green-100 disabled:bg-gray-100";
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputCls, className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(inputCls, className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputCls, "min-h-20", className)} {...props} />;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold md:text-2xl">{title}</h1>
        {subtitle && <div className="mt-0.5 text-sm text-gray-600">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "red" | "green" | "yellow" }) {
  return (
    <Card className="p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</div>
      <div className={cn("mt-1 text-2xl font-bold", tone === "red" && "text-red-600", tone === "green" && "text-brand-green", tone === "yellow" && "text-yellow-700")}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
    </Card>
  );
}

export function EmptyState({ icon = "🛍️", title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <div className="text-4xl" aria-hidden>
        {icon}
      </div>
      <div className="mt-3 font-semibold">{title}</div>
      {children && <div className="mt-2 text-sm text-gray-600">{children}</div>}
    </div>
  );
}

export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-xl border border-gray-200 bg-white", className)}>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn("px-3 py-2 align-top", className)}>
      {children}
    </td>
  );
}

export function Alert({ tone = "yellow", children }: { tone?: "yellow" | "red" | "green" | "blue"; children: ReactNode }) {
  const cls = { yellow: "bg-yellow-50 border-yellow-200 text-yellow-900", red: "bg-red-50 border-red-200 text-red-800", green: "bg-green-50 border-green-200 text-green-900", blue: "bg-blue-50 border-blue-200 text-blue-900" }[tone];
  return <div className={cn("rounded-lg border px-3 py-2 text-sm", cls)}>{children}</div>;
}
