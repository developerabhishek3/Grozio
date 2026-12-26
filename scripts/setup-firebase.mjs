import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

// Imports the public web configuration copied from Firebase console into .env.
function fail(message) {
  console.error(message);
  process.exit(1);
}

let input = "";
try {
  if (process.argv.includes("--clipboard")) {
    input = execFileSync("pbpaste", { encoding: "utf8" });
  } else {
    input = readFileSync(0, "utf8");
  }
} catch {
  fail("Could not read the Firebase configuration.");
}

function field(name) {
  const match = input.match(new RegExp(`(?:^|[\\s,{])["']?${name}["']?\\s*:\\s*["']([^"'\\r\\n]+)["']`));
  return match?.[1]?.trim() ?? "";
}

const apiKey = field("apiKey");
const projectId = field("projectId");
const appId = field("appId");
const authDomain = field("authDomain") || (projectId ? `${projectId}.firebaseapp.com` : "");

if (!/^[A-Za-z0-9_-]{20,}$/.test(apiKey) || !/^[a-z][a-z0-9-]{4,29}$/.test(projectId)) {
  fail("Firebase configuration not found. Copy the firebaseConfig object from Firebase console → Project settings → Your apps.");
}
if (!/^[A-Za-z0-9.-]+$/.test(authDomain) || (appId && !/^[A-Za-z0-9:_-]+$/.test(appId))) {
  fail("Firebase configuration contains an invalid authDomain or appId.");
}
if (!existsSync(".env")) fail("Run this command from the grozio folder after creating .env.");

let text = readFileSync(".env", "utf8");
const values = {
  SMS_PROVIDER: "firebase",
  FIREBASE_API_KEY: apiKey,
  FIREBASE_PROJECT_ID: projectId,
  FIREBASE_APP_ID: appId,
  FIREBASE_AUTH_DOMAIN: authDomain,
};
for (const [key, value] of Object.entries(values)) {
  const line = `${key}=${JSON.stringify(value)}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");
  if (pattern.test(text)) text = text.replace(pattern, () => line);
  else text += `${text.endsWith("\n") || !text ? "" : "\n"}${line}\n`;
}
writeFileSync(".env", text);
console.log(`Saved Firebase configuration for ${projectId} to .env. Restart the local server to use it.`);
