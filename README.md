# Bank ATM Network — GIS Monitoring & Optimization (Demo)

A self-contained, web-based GIS dashboard that simulates how a bank's **ATM switch /
monitoring system** (NCR, Diebold Nixdorf, BPC SmartVista, etc.) could feed a GIS
platform to **monitor, optimize, and plan** an ATM network in **Erbil, Kurdistan Region of Iraq**.

> **DEMO — Synthetic data, not affiliated with any institution.**
> All data is randomly generated. The bank is referred to generically as "Bank".

---

## What it does

Three tabs, all driven by local data files (no backend):

| Tab | Purpose | What a bank gets |
|---|---|---|
| **Live Monitoring** | Real-time network status map + KPIs + an **operations worklist** | The NOC view: what's down, what's low on cash, uptime/SLA, transaction volume. The worklist is a prioritized triage queue (P1 offline → P3 maintenance). |
| **CIT Routing** | Optimized **Cash-in-Transit** refill route from the central depot | Fewer truck-rolls and no cash-outs: stops, distance (km), estimated time, and total cash to load — adjustable by cash threshold. |
| **Coverage & Site Selection** | District choropleth by ATMs-per-10k + ranked underserved list + suggested new sites | Where to expand: concrete, ranked "add N ATMs in district X" recommendations vs. the network average. |

**Extras:** bilingual **EN/AR** with full RTL flip, simulated **LIVE** updates every ~10s,
marker clustering, mobile-responsive layout, and a persistent demo badge.

---

## Project structure

```
bank-atm-gis-demo/
├── index.html              # the dashboard (loads the assets below)
├── assets/
│   ├── app.js              # all dashboard logic (vanilla JS + Leaflet)
│   ├── i18n.js             # EN/AR string dictionary
│   └── styles.css          # custom styling on top of Tailwind (CDN)
├── data/
│   ├── atms.geojson        # main map-ready dataset (~90 ATMs)
│   ├── atms.csv            # bank-style flat export
│   ├── atms_bilingual.xlsx # EN/AR export
│   ├── cash_hub.geojson    # central cash depot (CIT start point)
│   └── districts.geojson   # district polygons + population + ATM density
├── scripts/
│   └── generate_data.py    # regenerates all datasets (seeded, reproducible)
└── README.md
```

Everything is **pure static** — HTML + JS + CDN libraries (Tailwind, Leaflet,
Leaflet.markercluster) + local data files. No build step, no API keys, no server code.

---

## Run locally

The dashboard fetches local JSON/GeoJSON, so it must be served over HTTP
(opening `index.html` directly via `file://` will be blocked by the browser).

```bash
cd bank-atm-gis-demo
python -m http.server 8000
# then open http://localhost:8000
```

Any static server works (e.g. `npx serve`, VS Code "Live Server"). That's it.

---

## Regenerate the data (optional)

The data files are already generated and committed. To recreate them:

```bash
cd bank-atm-gis-demo
pip install openpyxl          # only needed for the .xlsx export
python scripts/generate_data.py
```

The script is seeded (`random.seed(42)`) and date-anchored, so output is fully
**reproducible**. It prints a summary and a sample of 5 records, and writes all
five files into `data/`. Tune the network by editing the `DISTRICTS` table at the
top of the script (ATM counts, populations, coordinates, type mix).

### ATM data dictionary

| Field | Type | Notes |
|---|---|---|
| `atm_id` | string | `ERB-ATM-001` … |
| `terminal_id` | string | 8-digit switch terminal ID |
| `branch_name` / `branch_name_ar` | string | EN/AR location name |
| `district` / `district_ar` | string | one of 13 Erbil districts |
| `atm_type` | enum | `branch` / `standalone` / `mall_kiosk` |
| `lat` / `lng` | float | within Erbil |
| `status` | enum | `online` / `offline` / `low_cash` / `maintenance` |
| `cash_level_pct` | int | 0–100 (`low_cash` ⇒ < 20) |
| `cash_iqd` | int | ≈ cash% of 150,000,000 IQD capacity |
| `daily_transactions` | int | mall/branch high, outskirts low |
| `uptime_pct` | float | 90.0–99.9 (lower when down) |
| `fault_code` | string\|null | null when healthy; e.g. `COMMS_LOSS` |
| `last_refill_date` | date | within last 14 days |
| `last_txn_timestamp` | datetime | recent |
| `install_date` | date | spread over a few years |

---

## Deploy to Cloudflare Pages

This is a static site, so deployment is trivial. **No build command, output dir = root.**

### Option A — Drag & drop (fastest)
1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Drag the **`bank-atm-gis-demo/`** folder in.
3. Deploy. Done — you get a `*.pages.dev` URL.

### Option B — Connect a Git repo
1. Push this folder to GitHub/GitLab.
2. Cloudflare → **Pages** → **Connect to Git** → pick the repo.
3. Build settings:
   - **Framework preset:** None
   - **Build command:** *(leave empty)*
   - **Build output directory:** `/` (or the subfolder if the repo root differs)
4. Save & deploy. Every push auto-deploys.

### Option C — Wrangler CLI
```bash
npm i -g wrangler
wrangler pages deploy bank-atm-gis-demo --project-name bank-atm-gis-demo
```

### Optional: password-gate it for client-only viewing
For a private client preview, put the site behind **Cloudflare Access** (Zero Trust):

1. Cloudflare → **Zero Trust** → **Access** → **Applications** → **Add an application** → **Self-hosted**.
2. Set the application domain to your Pages URL (e.g. `bank-atm-gis-demo.pages.dev`).
3. Add a policy — e.g. **Allow** → emails ending in your client's domain, or a specific
   email list, or a one-time PIN.
4. Save. Visitors now hit a Cloudflare login before the dashboard loads — no code changes.

---

## Notes & limitations

- **Synthetic data only.** Coordinates, populations, and district polygons are
  approximate and for demonstration; not survey-grade.
- The "LIVE" effect is a client-side simulation that nudges statuses/cash every ~10s.
  In production this would be a websocket/polling feed from the ATM switch.
- CIT routing optimizes the stop order and draws the route on the **real Erbil street
  network** using the public **OSRM** routing engine (the line follows actual roads and
  reports true driving distance/time). If OSRM is unreachable (e.g. offline intranet),
  it automatically falls back to a straight-line nearest-neighbour estimate. For
  production / air-gapped deployments, **self-host OSRM** and point `CFG.osrmTrip` in
  `assets/app.js` at the internal URL.
- **Vehicle tracking** on the routing tab is a *demo simulation* (a truck animates along
  the planned route, auto-confirming each stop via geofence). In production this overlays
  the **live CIT vehicle GPS feed** vs. the planned route, logs each arrival by geofence,
  and cross-checks it against the ATM's own cash-refill event for end-to-end proof of service.
- Tailwind is loaded via CDN for zero-build convenience (it logs a production notice in the
  console — harmless for a demo; swap to the Tailwind CLI build for production).
