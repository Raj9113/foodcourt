# DESIGN SYSTEM — BITE RUSHH CAFE (WEB & PWA)

Apply this visual identity consistently across every customer, POS, display, and admin route. Keep all edits lightweight using Tailwind CSS variables—do NOT install extra UI libraries.

---

## 1. BRAND VIBE & PERSONALITY
- **Energy:** Fast, warm, appetizing street-cafe energy ("fresh, hot, zero-wait").
- **Signature Visual Cues (from `public/logo.png`):**
  - High-contrast **Espresso Roast Brown** paired with **Rush Flame Orange** on warm cream surfaces (never sterile pure-gray SaaS styling).
  - Subtle forward momentum: bold slightly italic or punchy display headings, crisp pill badges, and fast orange accent underlines/streaks for **EXPRESS** items.
  - High legibility in busy market lighting: large tap targets (min 48px height on `/menu` and `/pos`), thick contrast, `tabular-nums` on every ₹ price and P&L number.

---

## 2. EXACT COLOR PALETTE (CSS VARIABLES / TAILWIND)
Define these in `src/app/globals.css` (`@theme` for Tailwind v4 or `:root` + `tailwind.config` for v3):

- **Brand Espresso (Primary Dark / Headings / Sidebar):** `#331207`
- **Espresso Deep (Dark Display BG / Hover):** `#220C05`
- **Rush Flame Orange (Primary CTA / Active Tabs / Speed Badges):** `#E84A0C`
- **Rush Orange Hover:** `#CC3D06`
- **Citrus Splash Orange (Secondary Accent / Soft Highlights):** `#F57C1F`
- **Warm Milk Canvas (Main Page Background):** `#FFFDF9`
- **Soft Cream Surface (Cards / Inputs / Chips):** `#FAF4EC`
- **Pure White Elevated (Modals / Active Menu Cards):** `#FFFFFF`
- **Warm Sand Border (Dividers / Card Outlines):** `#EADFD2`
- **Muted Mocha (Secondary / Helper Text):** `#6E4F40`
- **Semantic Status Colors:**
  - **Success / Ready / Profit / >=58% CM:** `#16A34A` (soft bg `#DCFCE7`)
  - **Warning / Preparing / 50-58% CM:** `#D97706` (soft bg `#FEF3C7`)
  - **Alert / Shortage / Price Hike:** `#DC2626` (soft bg `#FEE2E2`)

---

## 3. TYPOGRAPHY (`next/font/google` in `src/app/layout.tsx`)
- **Display / Headings / Token Numbers:** `Outfit` (weights `700`, `800`) — punchy, bold, great for food headers and giant token digits.
- **UI Body / Prices / Tables:** `Plus Jakarta Sans` (weights `400`, `500`, `600`, `700`) — crisp on mobile screens and P&L tables.
- **Numbers Rule:** Apply `tabular-nums` to all currency (`₹`), order totals, and token counters.

---

## 4. ROUTE-BY-ROUTE UI STYLING RULES
1. **Customer QR Menu (`/menu` & `/order/[id]`):**
   - Background `#FFFDF9`, sticky top bar with `public/logo.png` (height `36px`), category filter pills in `#FAF4EC` (active pill `#331207` text white).
   - Menu cards: `#FFFFFF` with `1px solid #EADFD2`, `rounded-2xl`, bold `#331207` title, `#E84A0C` price & `+ ADD` button, small `#F57C1F` **"⚡ EXPRESS"** pill on quick-serve items.
   - Sticky bottom cart/checkout bar in `#E84A0C` with white bold text and item count.
   - Live `/order/[id]` screen: huge bold Token Number (`#18`) inside a `#FAF4EC` card with `#E84A0C` border and pulsing status badge (`PENDING` amber -> `PREPARING` orange -> `READY` green).
2. **Counter POS (`/pos`):**
   - Ultra-fast zero-clutter layout on `#FFFDF9`. Large square tap tiles (`min-h-[88px]`) grouped by station with subtle colored top accents.
   - Incoming QR Orders panel highlighted with `#FAF4EC` bg + `#E84A0C` left border; primary **Accept & Print Token** button in `#E84A0C` (full width, bold white).
3. **Public Token Display (`/display`):**
   - **Dark Espresso theme (`#220C05`)** for maximum contrast in bright market glare or night lighting.
   - Top header bar with `public/logo.png` inside a clean `#FFFDF9` pill badge.
   - Two-column split: **NOW SERVING** (massive `#22C55E` glowing numbers) vs. **PREPARING** (clean `#F57C1F` numbers).
4. **Owner Admin & P&L Dashboard (`/admin/*`):**
   - Left sidebar in `#331207` with `public/logo.png` in a warm cream badge at top; active nav item pill in `#E84A0C` text white; inactive text `#EADFD2`.
   - Main workspace `#FFFDF9` with crisp `#FFFFFF` KPI cards (`border-[#EADFD2]`, `rounded-xl`), `#331207` headline numbers, and Recharts bars in `#331207` (Revenue) + `#E84A0C` (Highlight) + `#16A34A` (Profit).

---

## 5. COMPONENT & MOTION GUARDRAILS
- Corners: `rounded-2xl` on cards, `rounded-xl` on buttons/inputs, `rounded-full` on status pills.
- Shadows: subtle warm shadows only (`shadow-sm`), never heavy dark drop shadows.
- Zero unnecessary animations that slow down budget Android phones—keep only fast `transition-colors duration-150` on taps and a gentle pulse on `READY` tokens.