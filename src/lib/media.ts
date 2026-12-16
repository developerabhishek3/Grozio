/** Resolve a stored image key/path to a browser URL (safe for client + server). */
export function publicUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith("http") || key.startsWith("/")) return key;
  return `/api/files/${key}`;
}
