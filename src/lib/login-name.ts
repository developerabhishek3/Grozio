/** Login and signup need a real name: trimmed, 2–80 characters. */
export function parseLoginName(raw: string | null | undefined): string | null {
  const name = raw?.trim().replace(/\s+/g, " ") ?? "";
  if (name.length < 2 || name.length > 80) return null;
  return name;
}
