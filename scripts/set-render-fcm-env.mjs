#!/usr/bin/env node
/**
 * Sets FIREBASE_SERVICE_ACCOUNT_JSON on the grozio Render web service and triggers deploy.
 * Reads value from grozio/.env and API key from ~/.render/cli.yaml (render login).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SERVICE_ID = "srv-dce65hmtlv9c73bhcl3g";
const ENV_KEY = "FIREBASE_SERVICE_ACCOUNT_JSON";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvValue() {
  const envPath = path.join(ROOT, ".env");
  const text = fs.readFileSync(envPath, "utf8");
  for (const line of text.split("\n")) {
    if (!line.startsWith(`${ENV_KEY}=`)) continue;
    const raw = line.slice(ENV_KEY.length + 1).trim();
    if (raw.startsWith('"') || raw.startsWith("'")) return JSON.parse(raw);
    return raw;
  }
  throw new Error(`${ENV_KEY} not found in grozio/.env`);
}

function loadRenderKey() {
  if (process.env.RENDER_API_KEY?.trim()) return process.env.RENDER_API_KEY.trim();
  const cfg = fs.readFileSync(path.join(process.env.HOME ?? "", ".render/cli.yaml"), "utf8");
  const m = cfg.match(/^    key:\s*(\S+)/m);
  if (!m) throw new Error("Run: render login");
  return m[1];
}

async function renderFetch(method, apiPath, body) {
  const key = loadRenderKey();
  const res = await fetch(`https://api.render.com/v1${apiPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Render API ${res.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

const value = loadEnvValue();
JSON.parse(value);

await renderFetch("PUT", `/services/${SERVICE_ID}/env-vars/${ENV_KEY}`, { value });
console.log(`Set ${ENV_KEY} on Render service ${SERVICE_ID}.`);

const deploy = await renderFetch("POST", `/services/${SERVICE_ID}/deploys`, { clearCache: "clear" });
const deployId = deploy?.id ?? deploy?.deploy?.id ?? "(unknown)";
console.log(`Deploy started: ${deployId}`);
console.log("Build runs prisma migrate deploy automatically (see render.yaml buildCommand).");