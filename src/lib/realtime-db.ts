/** Connection settings for the dedicated LISTEN client used by live order updates. */
export function realtimeClientConfig(databaseUrl: string) {
  const cleaned = databaseUrl.replace(/([?&])schema=\w+&?/g, "$1").replace(/[?&]$/, "").replace(/\?&/, "?");
  let hostname = "";
  try {
    hostname = new URL(cleaned).hostname;
  } catch {
    hostname = "";
  }
  const local = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  // Hosted Postgres (Render) presents a self-signed certificate. Prisma accepts it;
  // node-postgres rejects it unless verification is relaxed for this listener only.
  return local ? { connectionString: cleaned } : { connectionString: cleaned, ssl: { rejectUnauthorized: false as const } };
}
