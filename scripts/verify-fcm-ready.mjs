#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const grozio = process.cwd();
const envFile = path.join(grozio, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^FIREBASE_SERVICE_ACCOUNT_JSON=(.*)$/);
    if (!m) continue;
    const v = m[1].trim().replace(/^["']|["']$/g, "");
    if (v && !process.env.FIREBASE_SERVICE_ACCOUNT_JSON) process.env.FIREBASE_SERVICE_ACCOUNT_JSON = v;
  }
}
const nativeJson = path.join(grozio, "../native/android/app/google-services.json");
const hasSa = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim());
const hasGs = fs.existsSync(nativeJson);

console.log("FCM readiness:");
console.log(`  FIREBASE_SERVICE_ACCOUNT_JSON (server): ${hasSa ? "yes" : "MISSING"}`);
console.log(`  google-services.json (Android app):    ${hasGs ? "yes" : "MISSING — see native/FIREBASE_ANDROID.md"}`);
if (hasSa && hasGs) {
  console.log("\nReady to rebuild the Android app, deploy grozio, run db:migrate, then use Account → Test push notification.");
} else {
  console.log("\nPush will not work until both are set.");
  process.exitCode = 1;
}