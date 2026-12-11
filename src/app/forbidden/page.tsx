import Link from "next/link";

export default function Forbidden() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-5xl">🔒</div>
      <h1 className="text-xl font-bold">Access denied · पहुँच नहीं है</h1>
      <p className="text-sm text-gray-600">Your account doesn&apos;t have permission to view this page.</p>
      <Link href="/" className="font-semibold text-brand-green">
        ← Home
      </Link>
    </div>
  );
}
