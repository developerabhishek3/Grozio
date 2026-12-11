"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "./ui";

export type ActionResult = { ok: boolean; message?: string; error?: string; redirect?: string } | null;
export type FormAction = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

/**
 * Wraps a server action with pending state and inline success/error feedback.
 * Server actions are POSTed with Next.js' built-in origin check (CSRF protection).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  confirm,
  submitLabel,
  submitClassName,
  submitVariant = "primary",
}: {
  action: FormAction;
  children?: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  confirm?: string;
  submitLabel?: string;
  submitClassName?: string;
  submitVariant?: "primary" | "secondary" | "danger" | "yellow" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
    if (state?.redirect) router.push(state.redirect);
  }, [state, resetOnSuccess, router]);

  const variants = {
    primary: "bg-brand-green text-white hover:bg-brand-green-dark",
    secondary: "bg-white border border-gray-300 hover:bg-gray-50",
    danger: "bg-red-600 text-white hover:bg-red-700",
    yellow: "bg-brand-yellow hover:bg-brand-yellow-dark",
    outline: "border border-brand-green text-brand-green bg-white hover:bg-green-50",
  };

  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
        {submitLabel && (
          <button type="submit" className={cn("inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:opacity-50", variants[submitVariant], submitClassName)}>
            {pending ? "…" : submitLabel}
          </button>
        )}
      </fieldset>
      {state?.error && <p className="mt-2 text-sm font-medium text-red-600" role="alert">{state.error}</p>}
      {state?.ok && state.message && <p className="mt-2 text-sm font-medium text-brand-green">{state.message}</p>}
    </form>
  );
}
