"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "./ui";

export type ActionResult = { ok: boolean; message?: string; error?: string; redirect?: string } | null;
export type FormAction = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

type Draft = Record<string, string | string[]>;

function snapshotForm(form: HTMLFormElement): Draft {
  const data: Draft = {};
  const fd = new FormData(form);
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue; // files can't be restored
    if (k in data) {
      const cur = data[k];
      data[k] = Array.isArray(cur) ? [...cur, v] : [cur, v];
    } else data[k] = v;
  }
  return data;
}

function restoreForm(form: HTMLFormElement, data: Draft) {
  for (const [k, v] of Object.entries(data)) {
    const el = form.elements.namedItem(k);
    if (!el) continue;
    const values = new Set(Array.isArray(v) ? v : [v]);
    if (typeof RadioNodeList !== "undefined" && el instanceof RadioNodeList) {
      Array.from(el).forEach((node) => {
        if (!(node instanceof HTMLInputElement)) return;
        if (node.type === "checkbox" || node.type === "radio") node.checked = values.has(node.value);
        else node.value = Array.isArray(v) ? v[0]! : v;
      });
      continue;
    }
    if (el instanceof HTMLInputElement) {
      if (el.type === "file") continue;
      if (el.type === "checkbox" || el.type === "radio") el.checked = values.has(el.value);
      else el.value = Array.isArray(v) ? v[0]! : v;
    } else if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
      el.value = Array.isArray(v) ? v[0]! : v;
    }
  }
}

function readSessionDraft(key: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeSessionDraft(key: string, data: Draft) {
  try {
    sessionStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* ignore quota / private mode */
  }
}

function clearSessionDraft(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/**
 * Wraps a server action with pending state and inline success/error feedback.
 * On validation errors, typed field values are restored so a Server Component remount
 * does not wipe the form (file inputs still need re-selecting — browser security).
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
  const draftRef = useRef<Draft>({});
  const router = useRouter();
  const pathname = usePathname();
  const draftKey = `gz-form-draft:${pathname}`;

  const applyDraft = () => {
    const form = ref.current;
    if (!form) return;
    const draft = Object.keys(draftRef.current).length ? draftRef.current : readSessionDraft(draftKey);
    if (!draft || !Object.keys(draft).length) return;
    draftRef.current = draft;
    restoreForm(form, draft);
  };

  // Restore after every error result, and again when RSC replaces children.
  useLayoutEffect(() => {
    if (state && !state.ok) applyDraft();
  }, [state, children, draftKey]);

  // Catch late remounts after paint (Next.js router refresh).
  useEffect(() => {
    if (!state || state.ok) return;
    applyDraft();
    const t1 = window.setTimeout(applyDraft, 0);
    const t2 = window.setTimeout(applyDraft, 50);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [state, children, draftKey]);

  useEffect(() => {
    if (state?.ok) {
      clearSessionDraft(draftKey);
      draftRef.current = {};
      if (resetOnSuccess) ref.current?.reset();
    }
    if (state?.redirect) router.push(state.redirect);
  }, [state, resetOnSuccess, router, draftKey]);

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
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        const draft = snapshotForm(e.currentTarget);
        draftRef.current = draft;
        writeSessionDraft(draftKey, draft);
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
      {state?.error && (
        <p className="mt-2 text-sm font-medium text-red-600" role="alert">
          {state.error}
          <span className="mt-1 block text-xs font-normal text-gray-500">Any uploaded files need to be chosen again after a validation error.</span>
        </p>
      )}
      {state?.ok && state.message && <p className="mt-2 text-sm font-medium text-brand-green">{state.message}</p>}
    </form>
  );
}
