"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-4xl">⚠️</div>
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="text-sm text-gray-600">Please try again. If you were completing a delivery, reopen the assignment from the rider home.</p>
      <button type="button" onClick={() => reset()} className="rounded-lg bg-brand-green px-4 py-2 text-sm font-bold text-white">
        Reload
      </button>
    </div>
  );
}
