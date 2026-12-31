# DwaarTak — Niwari hyperlocal commerce & delivery

Bilingual (हिन्दी / English) web marketplace for Niwari, MP: customers order from local shops, shops
fulfil from a vendor portal, delivery partners deliver with OTP proof, and the owner runs everything
from the Super Admin panel (remotely, from Indore). Installable as a PWA; no app store needed.

| Area | URL | Who |
| --- | --- | --- |
| Store | `/` | Customers (and anyone browsing) |
| Vendor portal | `/vendor` (register at `/vendor/register`) | Shop owners |
| Delivery portal | `/delivery` (register at `/delivery/register`) | Riders |
| Super Admin | `/admin` | Numbers listed in `ADMIN_PHONES` |

Stack: Next.js 16 (App Router, server actions) · PostgreSQL + Prisma · cash on delivery · Firebase Phone Authentication ·
WhatsApp Cloud API (optional) · Server-Sent Events over Postgres `LISTEN/NOTIFY` for real-time updates ·
Maps: set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` for Google Maps + live routes (Zomato/Blinkit-style).
Without the key, free Leaflet + OSM is used.

## Run locally

Requires Node 20+ and PostgreSQL 14+.

```bash
cp .env.example .env          # then set DATABASE_URL, SESSION_SECRET, ADMIN_PHONES
# local testing: PAYMENT_PROVIDER="mock"
npm install
npm run db:migrate            # schema, indexes, CHECK constraints, append-only triggers
npm run db:seed               # settings, categories, Niwari zone, the 5 shops as LEADS (inactive)
npm run db:seed-demo          # OPTIONAL, local only: test logins + sample catalogue, activates shops
npm run dev                   # http://localhost:3000
npm run worker                # second terminal: runs scheduled jobs every minute
```

Login sends a real OTP by SMS through Firebase Phone Authentication. Configure Firebase as described below.
Demo accounts after `db:seed-demo`: customer `9000000021`, riders `9000000011`/`9000000012`,
vendors `9000000001`…`05`, admin = your `ADMIN_PHONES` number.

### Checks

```bash
npm run typecheck && npm run lint
npm test                                        # unit tests: pricing, order state machine, CSV, i18n, settings
BASE=http://localhost:3000 npm run test:e2e     # full flow against a running dev server with demo data
```

The end-to-end script logs in as every role and exercises: role isolation, CSRF, server-side pricing,
COD and online (mock gateway) orders, idempotent order creation, stock reservation, vendor accept →
prepare → ready, manual and automatic rider assignment, OTP delivery, ledger posting and immutability,
rejection → automatic refund, failed payments, admin refunds / COD deposits / payouts, CSV reports,
cron, audit log, and that every portal page renders.

## Test deploy on Render (no domain yet)

Netlify / static hosts will not work (needs Node + Postgres + cron). For a free test URL:

1. Push this repo to GitHub (public or private).
2. Sign up at [render.com](https://render.com) → **New** → **Blueprint** → select the repo.
   `render.yaml` creates a free web service + free Postgres.
3. In the dashboard, set **ADMIN_PHONES** to your number (`91XXXXXXXXXX`).
4. After the first deploy succeeds, open **Shell** on the web service and run:
   ```bash
   npm run db:seed
   ALLOW_TEST_PROVIDERS=true npm run db:seed-demo
   ```
5. Open `https://<service>.onrender.com` and log in with the OTP sent by SMS to your admin number.
6. Free tier sleeps after idle; first request may take ~30–60s. Uploaded files under
   `/tmp` are wiped on redeploy — fine for testing.

When you buy a domain later: add it in Render → Settings → Custom Domains, set `APP_URL`,
turn off `ALLOW_TEST_PROVIDERS`, and follow the go-live checklist below.

## Go-live checklist

1. **Hosting** — any Node host with a persistent process (Render, Railway, Fly.io, a VPS).
   Real-time uses a long-lived Postgres `LISTEN` connection, so `DATABASE_URL` must allow session
   connections (use the direct / session-mode URL, not a transaction pooler).
   Managed Postgres in Mumbai (`ap-south-1`) keeps latency low. Enable daily backups.
2. **Environment** — fill `.env.example` on the host. `NODE_ENV=production` automatically disables
   the mock gateway and the demo seed.
3. **Database** — `npm run db:migrate && npm run db:seed`. Do **not** run `db:seed-demo` in production.
4. **Razorpay** — complete KYC, set the live keys, and add the webhook
   `https://<your-domain>/api/webhooks/razorpay` with events `payment.captured`, `payment.failed`,
   `payment.authorized`, `refund.processed`, `refund.failed`. Orders are confirmed only by
   server-side signature verification or the webhook — never by the browser redirect.
5. **SMS** — enable Firebase Phone Authentication for India and add the live domains to Firebase authorized domains. Remove any Firebase test phone numbers before launch.
6. **Scheduler** — call `POST /api/cron/tick` every minute with header
   `Authorization: Bearer $CRON_SECRET` (host cron, `npm run worker` as a background worker, or GitHub Actions).
   It reconciles or expires unpaid online orders with the gateway, alerts the vendor and owner about
   unaccepted orders and auto-cancels them after the timeout, expires unanswered rider offers and
   re-assigns them, and marks riders offline when their location goes stale.
7. **Storage** — `STORAGE_DIR` must be a persistent volume (KYC documents, photos, delivery proofs).
   Private files are served only through `/api/files/…` with ownership checks.
8. **Shops** — the five Niwari businesses are seeded as `LEAD`. For each: confirm with the owner,
   create their vendor login (or let them self-register), verify documents in Admin → Shops,
   tick “owner verified”, verify bank details, then set status `ACTIVE`.
   Pharmacy and food stay disabled until the licences are verified and the feature flags are enabled in
   Admin → Settings.
9. **Native Android app** — after deploy, verify mobile JSON APIs (used by `native/`):
   `curl -sS -H "X-Client: dwaartak-mobile" https://dwaartak.in/api/mobile/home | head -c 80`
   must return `"ok":true`, not HTML 404.
10. **Policies** — edit About / Terms / Privacy / Refund / FAQ text in Admin → Settings → Policies, and
   have them reviewed before launch.

## Money & data rules

- All amounts are integer paise; GST rates in basis points; prices are GST-inclusive.
- Prices, fees, discounts and totals are always recomputed on the server.
- `ledger_entries`, `payment_events`, `audit_logs` and `order_status_history` are append-only
  (enforced by database triggers). Corrections are new entries.
- Vendors see only their own shop; riders only their assignments; customers only their orders.
- Bank account numbers and ID numbers are stored masked; card data is never stored.

## SMS OTP (Firebase) setup

1. Create a project in the [Firebase console](https://console.firebase.google.com/) and link a Cloud Billing account (Blaze plan).
2. Open **Security → Authentication → Sign-in method** and enable **Phone**.
3. In **Authentication → Settings → SMS region policy**, choose **Allow** and select only **India**.
4. In **Authentication → Settings → Authorized domains**, add `dwaartak.in`, `www.dwaartak.in` if used, and the Render domain if used. For local testing, add `127.0.0.1`.
5. In **Project settings → General → Your apps**, add a **Web app** and copy its Firebase configuration.
6. Copy that configuration to the clipboard and run the following from the `grozio` folder on macOS:

```bash
npm run setup:firebase -- --clipboard
```

Alternatively, set these variables manually in local `.env` and Render → Environment:

```bash
SMS_PROVIDER=firebase
FIREBASE_API_KEY=your_firebase_web_api_key
FIREBASE_PROJECT_ID=your_firebase_project_id
```

`FIREBASE_APP_ID` and `FIREBASE_AUTH_DOMAIN` are optional. The server verifies Firebase ID tokens with Google's public signing keys, so a Firebase service account is not required.

7. Restart the local server and open [http://127.0.0.1:3000/login](http://127.0.0.1:3000/login). Firebase restricts real phone authentication on `localhost`; use `127.0.0.1` for local testing.
8. Check `GET /api/health` → `smsOtpReady: true`.

The browser sends and confirms the OTP through Firebase with reCAPTCHA. The server checks the signed token, phone number, and authentication time, then creates the existing DwaarTak session and preserves user roles. Each login challenge expires after 5 minutes and can be used once.

MSG91 remains available as an optional legacy login provider by setting `SMS_PROVIDER=msg91` with `MSG91_AUTH_KEY` and `MSG91_OTP_TEMPLATE_ID`. Optional order-alert SMS still use MSG91 when configured.

## Google Maps setup

1. [Google Cloud Console](https://console.cloud.google.com/) → enable **Maps JavaScript API** and **Routes API**. Billing must be on. The Google project used for Firebase login works.
2. Create an API key → Application restrictions: Websites → `https://dwaartak.in/*`, `http://localhost:3000/*` and `http://127.0.0.1:3000/*`. API restrictions → only the two APIs above.
3. Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in `.env` (local) and in Render → Environment.
4. Restart `npm run dev` / redeploy. Live tracking, rider routes and address pins use Google. Without a key, or if Google rejects it, they use the free map.

## Known limitations

- Authorisation is enforced in the application layer (every query is scoped by role), not by Postgres row-level security.
- Rider live location is sent from the open browser tab (every ~4 s); a backgrounded phone browser may pause it.
- Admin screens are English-first; customer, vendor and rider screens are fully bilingual.
- File storage is local disk; swap `src/server/storage.ts` for S3/R2 if you run multiple servers.
