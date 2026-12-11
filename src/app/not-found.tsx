import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-5xl">🧭</div>
      <h1 className="text-xl font-bold">Page not found · पेज नहीं मिला</h1>
      <Link href="/" className="font-semibold text-brand-green">
        ← Home
      </Link>
    </div>
  );
}
