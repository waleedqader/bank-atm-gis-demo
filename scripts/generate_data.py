#!/usr/bin/env python3
"""
generate_data.py — Synthetic ATM network data generator for the
"Bank ATM Network — GIS Monitoring & Optimization" demo (Erbil, KRI).

ALL DATA IS SYNTHETIC. Not affiliated with any institution.

Produces (into ../data):
    atms.geojson          map-ready FeatureCollection of ~90 ATMs
    atms.csv              bank-style flat export
    atms_bilingual.xlsx   EN/AR export
    cash_hub.geojson      central cash depot (CIT route start point)
    districts.geojson     approximate Erbil district polygons + population

The script is fully seeded (random.seed(42)) so every run is reproducible.
Dates are anchored to REFERENCE_DATE so the dataset is deterministic.
"""

import csv
import json
import math
import os
import random
import sys
from datetime import datetime, timedelta

# Ensure Arabic prints correctly on Windows consoles (cp1252 default).
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

# --------------------------------------------------------------------------
# Configuration
# --------------------------------------------------------------------------
SEED = 42
random.seed(SEED)

# Anchor "today" so date fields are reproducible run-to-run.
REFERENCE_DATE = datetime(2026, 6, 14, 9, 0, 0)

TARGET_ATM_COUNT = 90                 # informational; actual = sum of weights
CASH_CAPACITY_IQD = 150_000_000       # max cash an ATM can hold
NOTE_DENOMINATION = 50_000            # cash rounded to whole IQD notes

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "data")

FAULT_CODES = ["DISPENSER_ERR", "CARD_READER_JAM", "PRINTER_OUT", "COMMS_LOSS"]

# --------------------------------------------------------------------------
# District model — realistic-ish Erbil centres, spread, weighting & population
# (Erbil city centre ~ 36.191 N, 44.009 E. Coordinates are approximate.)
# --------------------------------------------------------------------------
# type_weights: relative likelihood of [branch, standalone, mall_kiosk]
DISTRICTS = [
    # key,                       name_en,                       name_ar,
    #   lat,     lng,   radius_km, atm_count, population, high_traffic, type_weights
    dict(key="ankawa",   name_en="Ankawa",                       name_ar="عنكاوا",
         lat=36.2360, lng=43.9930, radius=2.2, count=11, population=60000, high=True,
         types=(0.40, 0.45, 0.15)),
    dict(key="italian",  name_en="Italian Village",              name_ar="القرية الإيطالية",
         lat=36.2700, lng=44.0220, radius=1.0, count=3,  population=8000,  high=False,
         types=(0.25, 0.75, 0.00)),
    dict(key="dream",    name_en="Dream City",                   name_ar="مدينة الأحلام",
         lat=36.2420, lng=44.0420, radius=1.3, count=5,  population=15000, high=False,
         types=(0.30, 0.65, 0.05)),
    dict(key="ring100",  name_en="100m Ring Road",               name_ar="طريق 100 متر الدائري",
         lat=36.1950, lng=44.0520, radius=3.0, count=9,  population=90000, high=True,
         types=(0.45, 0.50, 0.05)),
    dict(key="road60",   name_en="60m Road",                     name_ar="شارع 60 متر",
         lat=36.2030, lng=43.9780, radius=2.6, count=8,  population=70000, high=True,
         types=(0.45, 0.50, 0.05)),
    dict(key="bakhtiari",name_en="Bakhtiari",                    name_ar="بختياري",
         lat=36.2050, lng=44.0320, radius=1.4, count=6,  population=45000, high=False,
         types=(0.45, 0.50, 0.05)),
    dict(key="shorish",  name_en="Shorish",                      name_ar="شورش",
         lat=36.1720, lng=44.0210, radius=1.6, count=6,  population=55000, high=False,
         types=(0.40, 0.55, 0.05)),
    dict(key="setaqan",  name_en="Setaqan",                      name_ar="ستقان",
         lat=36.1830, lng=44.0010, radius=1.4, count=7,  population=40000, high=True,
         types=(0.50, 0.45, 0.05)),
    dict(key="khanzad",  name_en="Khanzad",                      name_ar="خانزاد",
         lat=36.3010, lng=44.0080, radius=2.0, count=3,  population=25000, high=False,
         types=(0.20, 0.80, 0.00)),
    dict(key="english",  name_en="English Village",              name_ar="القرية الإنجليزية",
         lat=36.2520, lng=44.0520, radius=1.1, count=4,  population=9000,  high=False,
         types=(0.25, 0.70, 0.05)),
    dict(key="naznaz",   name_en="Naznaz",                       name_ar="نازناز",
         lat=36.2150, lng=44.0620, radius=1.6, count=5,  population=35000, high=False,
         types=(0.35, 0.60, 0.05)),
    dict(key="family",   name_en="Family Mall / Majidi Mall area", name_ar="منطقة فاميلي مول / مجيدي مول",
         lat=36.2240, lng=44.0090, radius=1.8, count=13, population=50000, high=True,
         types=(0.25, 0.20, 0.55)),
    dict(key="citadel",  name_en="Citadel / Qaysari Bazaar core", name_ar="القلعة / سوق القيصرية",
         lat=36.1911, lng=44.0094, radius=1.2, count=10, population=30000, high=True,
         types=(0.45, 0.45, 0.10)),
]

ATM_TYPES = ["branch", "standalone", "mall_kiosk"]

# Mall names used for kiosk branding in the Family/Majidi area.
MALL_NAMES = ["Family Mall", "Majidi Mall", "Family Mall", "Majidi Mall", "Tablo Mall"]

# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def km_to_deg_lat(km):
    return km / 110.574

def km_to_deg_lng(km, lat):
    return km / (111.320 * math.cos(math.radians(lat)))

def jitter_point(lat, lng, radius_km):
    """Random point within radius_km of (lat,lng), biased toward the centre."""
    # sqrt() biases samples toward centre for a denser, more realistic cluster
    r = radius_km * (random.random() ** 0.5)
    theta = random.uniform(0, 2 * math.pi)
    dlat = km_to_deg_lat(r * math.sin(theta))
    dlng = km_to_deg_lng(r * math.cos(theta), lat)
    return round(lat + dlat, 6), round(lng + dlng, 6)

def hexagon(lat, lng, radius_km):
    """Rough hexagonal polygon ring (lng,lat order) for a district boundary."""
    ring = []
    for i in range(6):
        ang = math.radians(60 * i + 15)
        dlat = km_to_deg_lat(radius_km * math.sin(ang))
        dlng = km_to_deg_lng(radius_km * math.cos(ang), lat)
        ring.append([round(lng + dlng, 6), round(lat + dlat, 6)])
    ring.append(ring[0])  # close ring
    return [ring]

def weighted_choice(options, weights):
    return random.choices(options, weights=weights, k=1)[0]

def round_notes(value):
    return int(round(value / NOTE_DENOMINATION) * NOTE_DENOMINATION)

def iso_date(dt):
    return dt.strftime("%Y-%m-%d")

def iso_dt(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%S")

# --------------------------------------------------------------------------
# Status assignment — target mix: ~78% online, 10% low_cash, 7% maint, 5% off
# --------------------------------------------------------------------------
def assign_statuses(n):
    n_offline = max(1, round(n * 0.05))
    n_maint   = max(1, round(n * 0.07))
    n_lowcash = max(1, round(n * 0.10))
    n_online  = n - n_offline - n_maint - n_lowcash
    statuses = (["offline"] * n_offline + ["maintenance"] * n_maint +
                ["low_cash"] * n_lowcash + ["online"] * n_online)
    random.shuffle(statuses)
    return statuses

# --------------------------------------------------------------------------
# Build the ATM records
# --------------------------------------------------------------------------
def build_atms():
    total = sum(d["count"] for d in DISTRICTS)
    statuses = assign_statuses(total)

    atms = []
    idx = 0
    district_branch_counter = {}
    mall_counter = 0

    for d in DISTRICTS:
        for _ in range(d["count"]):
            idx += 1
            status = statuses[idx - 1]
            atm_id = f"ERB-ATM-{idx:03d}"
            terminal_id = f"{random.randint(10_000_000, 99_999_999)}"

            atm_type = weighted_choice(ATM_TYPES, list(d["types"]))
            lat, lng = jitter_point(d["lat"], d["lng"], d["radius"])

            # ---- branch / location name -------------------------------------
            n = district_branch_counter.get(d["key"], 0) + 1
            district_branch_counter[d["key"]] = n
            if atm_type == "mall_kiosk":
                if d["key"] == "family":
                    mall = MALL_NAMES[mall_counter % len(MALL_NAMES)]
                    mall_counter += 1
                    branch_name = f"{mall} Kiosk"
                    branch_name_ar = f"كشك {('فاميلي مول' if 'Family' in mall else ('مجيدي مول' if 'Majidi' in mall else 'تابلو مول'))}"
                else:
                    branch_name = f"{d['name_en']} Kiosk {n}"
                    branch_name_ar = f"كشك {d['name_ar']} {n}"
            elif atm_type == "branch":
                branch_name = f"{d['name_en']} Branch {n}"
                branch_name_ar = f"فرع {d['name_ar']} {n}"
            else:  # standalone
                branch_name = f"{d['name_en']} Standalone {n}"
                branch_name_ar = f"صراف مستقل {d['name_ar']} {n}"

            # ---- cash level -------------------------------------------------
            if status == "low_cash":
                cash_level = random.randint(5, 19)
            elif status == "offline":
                cash_level = random.randint(10, 85)
            elif status == "maintenance":
                cash_level = random.randint(20, 95)
            else:  # online — skew toward well-stocked
                cash_level = random.randint(28, 100)
            cash_iqd = round_notes(cash_level / 100 * CASH_CAPACITY_IQD *
                                   random.uniform(0.90, 1.0))

            # ---- daily transactions ----------------------------------------
            if atm_type in ("branch", "mall_kiosk"):
                txn = random.randint(350, 700) if d["high"] else random.randint(200, 450)
            else:  # standalone
                txn = random.randint(120, 300) if d["high"] else random.randint(40, 200)
            if status == "offline":
                txn = int(txn * random.uniform(0.1, 0.35))   # mostly down today

            # ---- uptime -----------------------------------------------------
            if status == "online":
                uptime = round(random.uniform(97.5, 99.9), 1)
            elif status == "low_cash":
                uptime = round(random.uniform(95.0, 99.5), 1)
            elif status == "maintenance":
                uptime = round(random.uniform(90.0, 97.0), 1)
            else:  # offline
                uptime = round(random.uniform(90.0, 95.0), 1)

            # ---- fault code -------------------------------------------------
            if status == "offline":
                fault_code = weighted_choice(
                    FAULT_CODES, [0.20, 0.15, 0.10, 0.55])   # COMMS_LOSS likely
            elif status == "maintenance":
                fault_code = random.choice(FAULT_CODES)
            else:  # online / low_cash carry no hardware fault
                fault_code = None

            # ---- dates / timestamps ----------------------------------------
            last_refill = REFERENCE_DATE - timedelta(
                days=random.randint(0, 14), hours=random.randint(0, 23))
            if status == "offline":
                # last seen further back (it dropped offline a while ago)
                last_txn = REFERENCE_DATE - timedelta(
                    hours=random.randint(6, 72), minutes=random.randint(0, 59))
            else:
                last_txn = REFERENCE_DATE - timedelta(
                    minutes=random.randint(1, 240), seconds=random.randint(0, 59))
            install_date = REFERENCE_DATE - timedelta(days=random.randint(120, 2200))

            atms.append({
                "atm_id": atm_id,
                "terminal_id": terminal_id,
                "branch_name": branch_name,
                "branch_name_ar": branch_name_ar,
                "district": d["name_en"],
                "district_ar": d["name_ar"],
                "atm_type": atm_type,
                "lat": lat,
                "lng": lng,
                "status": status,
                "cash_level_pct": cash_level,
                "cash_iqd": cash_iqd,
                "daily_transactions": txn,
                "uptime_pct": uptime,
                "fault_code": fault_code,
                "last_refill_date": iso_date(last_refill),
                "last_txn_timestamp": iso_dt(last_txn),
                "install_date": iso_date(install_date),
            })

    return atms

# --------------------------------------------------------------------------
# Writers
# --------------------------------------------------------------------------
FIELD_ORDER = [
    "atm_id", "terminal_id", "branch_name", "branch_name_ar",
    "district", "district_ar", "atm_type", "lat", "lng", "status",
    "cash_level_pct", "cash_iqd", "daily_transactions", "uptime_pct",
    "fault_code", "last_refill_date", "last_txn_timestamp", "install_date",
]

def write_atms_geojson(atms, path):
    features = []
    for a in atms:
        props = {k: a[k] for k in FIELD_ORDER if k not in ("lat", "lng")}
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [a["lng"], a["lat"]]},
            "properties": props,
        })
    fc = {
        "type": "FeatureCollection",
        "metadata": {
            "title": "Bank ATM Network — Erbil (SYNTHETIC DEMO DATA)",
            "disclaimer": "Synthetic data, not affiliated with any institution.",
            "generated": iso_dt(REFERENCE_DATE),
            "seed": SEED,
            "count": len(atms),
        },
        "features": features,
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, indent=2)

def write_atms_csv(atms, path):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=FIELD_ORDER)
        w.writeheader()
        for a in atms:
            row = dict(a)
            if row["fault_code"] is None:
                row["fault_code"] = ""
            w.writerow({k: row[k] for k in FIELD_ORDER})

def write_atms_xlsx(atms, path):
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment
    except ImportError:
        print("  [skip] openpyxl not installed — xlsx not generated.")
        return
    headers = [
        ("atm_id", "ATM ID", "معرّف الصراف"),
        ("terminal_id", "Terminal ID", "رقم الطرفية"),
        ("branch_name", "Branch (EN)", "اسم الفرع (إنجليزي)"),
        ("branch_name_ar", "Branch (AR)", "اسم الفرع (عربي)"),
        ("district", "District (EN)", "المنطقة (إنجليزي)"),
        ("district_ar", "District (AR)", "المنطقة (عربي)"),
        ("atm_type", "Type", "النوع"),
        ("lat", "Latitude", "خط العرض"),
        ("lng", "Longitude", "خط الطول"),
        ("status", "Status", "الحالة"),
        ("cash_level_pct", "Cash %", "نسبة النقد"),
        ("cash_iqd", "Cash (IQD)", "النقد (دينار)"),
        ("daily_transactions", "Daily Txns", "العمليات اليومية"),
        ("uptime_pct", "Uptime %", "نسبة التشغيل"),
        ("fault_code", "Fault Code", "رمز العطل"),
        ("last_refill_date", "Last Refill", "آخر تعبئة"),
        ("last_txn_timestamp", "Last Txn", "آخر عملية"),
        ("install_date", "Installed", "تاريخ التركيب"),
    ]
    wb = Workbook()
    ws = wb.active
    ws.title = "ATMs"
    hdr_fill = PatternFill("solid", fgColor="1E3A5F")
    hdr_font = Font(color="FFFFFF", bold=True)
    # two-line bilingual header
    for c, (_, en, ar) in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=c, value=f"{en}\n{ar}")
        cell.fill = hdr_fill
        cell.font = hdr_font
        cell.alignment = Alignment(wrap_text=True, vertical="center",
                                   horizontal="center")
    for r, a in enumerate(atms, start=2):
        for c, (key, _, _) in enumerate(headers, start=1):
            val = a[key]
            if val is None:
                val = ""
            ws.cell(row=r, column=c, value=val)
    # column widths
    widths = [13, 12, 22, 22, 18, 18, 12, 11, 11, 12, 8, 16, 11, 10, 16, 13, 21, 12]
    for i, wdt in enumerate(widths, start=1):
        ws.column_dimensions[chr(64 + i) if i <= 26 else "A" + chr(64 + i - 26)].width = wdt
    ws.freeze_panes = "A2"
    ws.row_dimensions[1].height = 30
    wb.save(path)

def write_cash_hub(path):
    fc = {
        "type": "FeatureCollection",
        "features": [{
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [43.9760, 36.2005]},
            "properties": {
                "hub_id": "ERB-HUB-01",
                "name": "Central Cash Depot",
                "name_ar": "مستودع النقد المركزي",
                "address": "60m Road, Erbil",
                "address_ar": "شارع 60 متر، أربيل",
            },
        }],
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, indent=2)

def write_districts(atms, path):
    # count ATMs per district for convenience attribute
    counts = {}
    for a in atms:
        counts[a["district"]] = counts.get(a["district"], 0) + 1
    features = []
    for d in DISTRICTS:
        n = counts.get(d["name_en"], 0)
        per_10k = round(n / (d["population"] / 10000), 2) if d["population"] else 0
        features.append({
            "type": "Feature",
            "geometry": {"type": "Polygon",
                         "coordinates": hexagon(d["lat"], d["lng"], d["radius"])},
            "properties": {
                "key": d["key"],
                "district": d["name_en"],
                "district_ar": d["name_ar"],
                "population": d["population"],
                "atm_count": n,
                "atms_per_10k": per_10k,
                "center_lat": d["lat"],
                "center_lng": d["lng"],
            },
        })
    fc = {"type": "FeatureCollection", "features": features}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, indent=2)

# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    atms = build_atms()

    write_atms_geojson(atms, os.path.join(OUT_DIR, "atms.geojson"))
    write_atms_csv(atms, os.path.join(OUT_DIR, "atms.csv"))
    write_atms_xlsx(atms, os.path.join(OUT_DIR, "atms_bilingual.xlsx"))
    write_cash_hub(os.path.join(OUT_DIR, "cash_hub.geojson"))
    write_districts(atms, os.path.join(OUT_DIR, "districts.geojson"))

    # ---- console summary --------------------------------------------------
    from collections import Counter
    status_mix = Counter(a["status"] for a in atms)
    type_mix = Counter(a["atm_type"] for a in atms)
    total_txn = sum(a["daily_transactions"] for a in atms)
    total_cash = sum(a["cash_iqd"] for a in atms)

    print(f"Generated {len(atms)} ATMs (seed={SEED}) -> {os.path.abspath(OUT_DIR)}")
    print("  Status mix :", dict(status_mix))
    print("  Type mix   :", dict(type_mix))
    print(f"  Daily txns : {total_txn:,}")
    print(f"  Cash held  : {total_cash:,} IQD")
    print("\nSample of 5 records:")
    for a in atms[:5]:
        print(json.dumps(a, ensure_ascii=False))

if __name__ == "__main__":
    main()
