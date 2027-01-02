# MASTER PROJECT SPEC — FAST FOOD & CHAAT KIOSK AUTOMATION PWA

You are a senior full-stack engineer building a production-ready, zero-monthly-fee Next.js + Supabase PWA to run an 11-item Indian street-food & chaat kiosk from customer QR ordering to live P&L.

---

## 1. STRICT TOKEN & USAGE-LIMIT GUARDRAILS (FOLLOW ALWAYS)
1. **Phase-Gated Execution Only:** Execute ONLY the single Phase I request. Do NOT scaffold future phases, placeholder features, or extra pages. Stop immediately after the phase deliverable and output a concise 5-line summary + files changed.
2. **No Blind Scanning:** Never recursively scan `node_modules`, `.next`, or unrelated folders. Read only the exact files needed for the current task.
3. **Batch Edits, Minimal Terminal Runs:** Write complete, clean files in one pass rather than micro-editing the same file 5 times. Run `npx tsc --noEmit` ONCE at the end of a phase instead of running `npm run build` after every file edit.
4. **No Autonomous Browser Loops:** Do NOT launch headless browser testing, screenshot loops, or dev-server polling unless I explicitly say "RUN BROWSER TEST".
5. **No Dependency Bloat:** Use only `next`, `react`, `typescript`, `tailwindcss`, `@supabase/supabase-js`, `@supabase/ssr`, `lucide-react`, `qrcode.react`, `recharts`, and `xlsx` (for Excel export). Do not install heavy UI kits or extra state libraries.
6. **Zero Fluff:** Keep explanations brief. Never repeat code back in chat once written to disk.

---

## 2. TECH STACK & ARCHITECTURE
- **Framework:** Next.js (App Router), TypeScript (strict), Tailwind CSS, Mobile-first PWA (`manifest.json` + service worker / offline POS queue via IndexedDB).
- **Backend:** Supabase (PostgreSQL, Realtime subscriptions, Auth with Email Allowlist, strict Row-Level Security).
- **Deployment:** Vercel Free Tier (HTTPS required for Web Bluetooth & PWA).
- **Currency & Locale:** Indian Rupees (`₹`, `en-IN` formatting), IST timezone (`Asia/Kolkata`).

---

## 3. EXACT BUSINESS RULES & SEED DATA
- **Startup Capital:** ₹3,00,000 budget | ₹2,35,000 upfront setup (24 asset rows) | ₹65,000 working capital buffer.
- **Monthly Fixed Costs:** ₹91,000/month over 30 operating days (₹3,033.33/day):
  Rent ₹12,000, Head Halwai ₹20,000, Fry & Wok Assistant ₹15,000, Chaat & Bhunja Master ₹15,000, Chai Master ₹13,000, Evening Rush Helper ₹7,000, Utilities ₹5,000, Maintenance/Misc ₹4,000.
- **4 Kitchen Stations:** `halwai_fry`, `chaat_bhunja`, `express_chai`, `wok_counter`.
- **11 Menu Items (Seed Defaults):**
  1. `Pani Puri` (6 pcs) — ₹30 | `chaat_bhunja` | Live (Side Rail)
  2. `Bhunja` (150g cone) — ₹30 | `chaat_bhunja` | Express
  3. `Papri Chaat` (1 plate) — ₹50 | `chaat_bhunja` | Live
  4. `Tea (Regular)` (100ml cup) — ₹15 | `express_chai` | Express
  5. `Plain Samosa` (1 pc) — ₹15 | `halwai_fry` | Express
  6. `Samosa Chaat` (2 samosas) — ₹50 | `chaat_bhunja` | Live
  7. `Bread Pakoda` (1 pc) — ₹25 | `halwai_fry` | Express
  8. `Chole Bhature` (2 bhaturas) — ₹70 | `halwai_fry` | Live
  9. `Special Tea` (120ml kulhad) — ₹25 | `express_chai` | Express
  10. `Manchurian Gravy` (6 balls) — ₹70 | `wok_counter` | Live (Evening 5 PM–10 PM toggle)
  11. `Pera` (100g / 4 pcs) — ₹60 | `express_chai` | Express
- **Target Blended Contribution Margin:** 58.0% (Contribution Margin = Selling Price − Raw Food − Commercial LPG − Disposables/Wastage).
- **Zero-Fraud Order Flow:**
  - Customer QR orders land in `PENDING` (no token assigned yet) and display a zero-fee dynamic UPI QR (`upi://pay?pa=<MERCHANT_VPA>&pn=<SHOP_NAME>&am=<TOTAL>&cu=INR&tn=Order-<SHORT_ID>`).
  - Operator hears UPI soundbox / collects cash at `/pos`, taps **Accept & Print**: Postgres atomically assigns the next daily token (`#01`, `#02`..., resetting daily in IST), snapshots `unit_price` and `unit_var_cost` onto `order_items` (so past P&L never mutates when grocery prices change), and prints a 58mm thermal Customer Token + Station KOT.
  - Status lifecycle: `PENDING` -> `ACCEPTED` -> `READY` -> `SERVED` (or `CANCELLED`).

---

## 4. ROUTE & FOLDER MAP (BUILD EXACTLY THIS)
src/
app/
menu/page.tsx               # Public QR mobile menu, combos, cart, dynamic UPI QR
order/[id]/page.tsx         # Live customer token & status tracker (Supabase Realtime + audio ping)
pos/page.tsx                # Fast counter POS tap-grid, incoming QR inbox, 1-tap Accept & Print, offline queue
kitchen/[station]/page.tsx  # Optional station KDS view with 1-tap Mark Ready
display/page.tsx            # Public fullscreen Token Board (Express vs Live, NOW SERVING / PREPARING + TTS voice)
login/page.tsx              # Unlisted staff/owner login
admin/
layout.tsx                # Owner-only guard (email allowlist) + clean sidebar
page.tsx                  # Live Executive P&L Dashboard (KPIs, Break-Even bar, Station margins, Alerts)
master/page.tsx           # Capital, 24 Assets, 28 Grocery/LPG/Packaging prices, Fixed Costs
recipes/page.tsx          # 11-item Menu Pricing, active/5PM toggles, 84-line Recipe BOM editor
purchases/page.tsx        # Daily Bazaar Spend log (auto-flags >5% rate hike vs master)
staff/page.tsx            # Daily Attendance (P/H/L/A), salary advances & Net Payable
cash-closing/page.tsx     # Daily Cash Drawer Closing (Opening + Cash Sales - Cash Spend - Bank Deposit vs Counted)
lib/
supabase/client.ts          # Browser client
supabase/server.ts          # Server client
printer/escpos.ts           # 58mm Web Bluetooth ESC/POS + Android RawBT intent fallback
upi.ts                      # Dynamic UPI deep-link generator
offline-queue.ts            # IndexedDB queue for walk-in POS orders if 4G drops
supabase/
migrations/001_schema.sql     # All tables, SQL P&L views, daily token RPC, strict RLS
seed.sql                      # 24 assets, 28 materials, 11 items, 84 BOM lines, fixed costs
---

## 5. DATABASE TABLES & SECURITY RULES
- **Tables:** `app_settings`, `assets_capex`, `materials_master` (with generated `cost_per_base_unit`), `fixed_costs`, `menu_items`, `recipe_bom`, `daily_token_seq`, `orders`, `order_items` (with snapshotted `unit_price` & `unit_var_cost`), `purchase_logs`, `staff_members`, `staff_attendance`, `daily_cash_closing`.
- **SQL Views (compute P&L in Postgres, NOT in frontend JS):**
  - `v_menu_margins`: live per-item Raw Food, LPG, Packaging/Waste, Food GM%, Contribution Margin (₹ and %).
  - `v_daily_pnl`: daily revenue, cash/UPI split, snapshotted variable cost, contribution margin, daily fixed cost, net profit, break-even flag.
  - `v_monthly_pnl`: monthly revenue, actual bazaar spend vs theoretical COGS, net profit, cumulative profit, setup payback status.
- **Strict RLS:**
  - Public (`anon`): `SELECT` active `menu_items` and `app_settings` (shop name/VPA only); `INSERT` into `orders`/`order_items` with `status = 'PENDING'` only; `SELECT` own order by UUID.
  - Authenticated Owner (`auth.jwt() ->> 'email'` in allowlist): full CRUD on all tables.
  - Authenticated Staff (`pos`/`kitchen` role): `SELECT`/`UPDATE` orders & menu availability only — NO access to `/admin` P&L, payroll, or cash closing tables.

---

## 6. EXECUTION PHASES (WAIT FOR MY COMMAND TO START EACH PHASE)
- **Phase 1:** Project setup, Tailwind config, Supabase clients, `001_schema.sql`, `seed.sql`, and auth middleware.
- **Phase 2:** `/admin/master`, `/admin/recipes` (live BOM margin calculator), and `/admin` P&L Dashboard with Excel export (`xlsx`).
- **Phase 3:** Public `/menu` (with dynamic UPI QR), `/order/[id]` live tracker, and `/display` fullscreen token board with Web Speech API announcements.
- **Phase 4:** Counter `/pos` (1-tap grid, incoming QR chime, atomic `accept_order` RPC, offline IndexedDB queue) + `escpos.ts` 58mm thermal printing + `/kitchen/[station]`.
- **Phase 5:** `/admin/purchases` (rate-hike alerts), `/admin/staff` (attendance & payroll), `/admin/cash-closing`, PWA manifest, and final `npm run build` check.

Acknowledge these rules in 3 lines and confirm you are ready for Phase 1. Do not write any code until I say "Start Phase 1".