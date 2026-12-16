import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { displayPhone } from "@/lib/phone";

export default async function Forbidden() {
  const user = await getCurrentUser();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-5xl">🔒</div>
      <h1 className="text-xl font-bold">Access denied · पहुँच नहीं है</h1>
      <p className="text-sm text-gray-600">Your account doesn&apos;t have permission to view this page.</p>
      {user && (
        <p className="max-w-sm text-xs text-gray-500">
          Signed in as {displayPhone(user.phone)} ({user.role}). Admin access requires this number to be listed in{" "}
          <code className="rounded bg-gray-100 px-1">ADMIN_PHONES</code> on the server, then log in again.
        </p>
      )}
      <div className="flex gap-4 text-sm font-semibold text-brand-green">
        <Link href="/">← Home</Link>
        <Link href="/login?next=/admin">Log in again</Link>
      </div>
    </div>
  );
}
