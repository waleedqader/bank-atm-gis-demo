/* =========================================================================
   app.js — Bank ATM Network GIS demo (Erbil).
   Vanilla JS + Leaflet. Three tabs: Live Monitoring, CIT Routing, Coverage.
   ALL DATA SYNTHETIC.
   ========================================================================= */
"use strict";

/* ----------------------------- Config ---------------------------------- */
const CFG = {
  center: [36.205, 44.015],
  zoom: 12,
  cashCapacity: 150_000_000,   // matches generate_data.py
  truckSpeedKmh: 28,
  serviceMinPerStop: 12,
  liveIntervalMs: 10_000,
  tiles: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  tileAttr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  // OSRM public routing engine (Trip service solves the stop order + road geometry).
  // For production / offline, self-host OSRM and point this at the internal URL.
  osrmTrip: "https://router.project-osrm.org/trip/v1/driving/",
};

const STATUS_COLORS = {
  online: "#16a34a", offline: "#dc2626",
  low_cash: "#f59e0b", maintenance: "#6b7280",
};
const STATUSES = ["online", "low_cash", "maintenance", "offline"];
const TYPES = ["branch", "standalone", "mall_kiosk"];

/* ----------------------------- State ----------------------------------- */
const S = {
  lang: "en",
  atms: [],            // live, mutable
  districts: [],       // district feature props
  districtPolys: [],   // raw features
  hub: null,           // {lat,lng,props}
  activeTab: "monitor",
  filters: {
    district: "ALL",
    statuses: new Set(STATUSES),
    types: new Set(TYPES),
  },
  maps: {},            // id -> Leaflet map
  layers: {},          // misc layer refs
  markerById: {},      // atm_id -> marker (monitor map)
  showSites: true,
};

/* --------------------------- Utilities --------------------------------- */
const t = (k) => (I18N[S.lang] && I18N[S.lang][k]) || I18N.en[k] || k;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const numFmt = () => new Intl.NumberFormat(S.lang === "ar" ? "ar-IQ" : "en-US");
const fmtNum = (n) => numFmt().format(Math.round(n));
const fmtIQD = (n) => `${fmtNum(n)} ${S.lang === "ar" ? "د.ع" : "IQD"}`;
function fmtIQDShort(n) {
  const sign = S.lang === "ar" ? "د.ع" : "IQD";
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B ${sign}`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M ${sign}`;
  return `${fmtNum(n)} ${sign}`;
}

function haversine(a, b) {
  const R = 6371, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]), dLng = toRad(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function localName(en, ar) { return S.lang === "ar" ? ar : en; }

/* --------------------------- Data loading ------------------------------ */
async function loadData() {
  const [atmsR, hubR, distR] = await Promise.all([
    fetch("data/atms.geojson").then((r) => r.json()),
    fetch("data/cash_hub.geojson").then((r) => r.json()),
    fetch("data/districts.geojson").then((r) => r.json()),
  ]);

  S.atms = atmsR.features.map((f) => ({
    ...f.properties,
    lat: f.geometry.coordinates[1],
    lng: f.geometry.coordinates[0],
  }));

  const h = hubR.features[0];
  S.hub = { lat: h.geometry.coordinates[1], lng: h.geometry.coordinates[0], props: h.properties };

  S.districtPolys = distR.features;
  S.districts = distR.features.map((f) => f.properties);
}

/* --------------------------- Map helpers ------------------------------- */
function getMap(id) {
  if (S.maps[id]) return S.maps[id];
  const map = L.map(id, { zoomControl: true }).setView(CFG.center, CFG.zoom);
  L.tileLayer(CFG.tiles, { attribution: CFG.tileAttr, maxZoom: 19 }).addTo(map);
  S.maps[id] = map;
  return map;
}
function atmIcon(status) {
  return L.divIcon({
    className: "",
    html: `<div class="atm-marker s-${status}"></div>`,
    iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -9],
  });
}

/* --------------------------- Popups ------------------------------------ */
function cashColor(pct) {
  if (pct < 20) return STATUS_COLORS.low_cash;
  if (pct < 50) return "#eab308";
  return STATUS_COLORS.online;
}
function popupHtml(a) {
  const fault = a.fault_code ? a.fault_code : t("noFault");
  return `
    <div class="popup-title">${localName(a.branch_name, a.branch_name_ar)}</div>
    <div class="popup-sub">${a.atm_id} · ${t("terminal")} ${a.terminal_id}</div>
    <div class="popup-row"><span>${t("status")}</span>
      <span style="color:${STATUS_COLORS[a.status]}">${t(a.status)}</span></div>
    <div class="popup-row"><span>${t("type")}</span><span>${t(a.atm_type)}</span></div>
    <div class="popup-row"><span>${t("district")}</span>
      <span>${localName(a.district, a.district_ar)}</span></div>
    <div class="popup-row"><span>${t("cashLevel")}</span><span>${a.cash_level_pct}%</span></div>
    <div class="cashbar"><div style="width:${a.cash_level_pct}%;background:${cashColor(a.cash_level_pct)}"></div></div>
    <div class="popup-row" style="margin-top:.4rem"><span>${t("cashLevel")} (IQD)</span>
      <span>${fmtNum(a.cash_iqd)}</span></div>
    <div class="popup-row"><span>${t("transactions")}</span><span>${fmtNum(a.daily_transactions)}</span></div>
    <div class="popup-row"><span>${t("uptime")}</span><span>${a.uptime_pct}%</span></div>
    <div class="popup-row"><span>${t("fault")}</span><span>${fault}</span></div>
    <div class="popup-row"><span>${t("lastRefill")}</span><span>${a.last_refill_date}</span></div>
  `;
}

/* ======================================================================= */
/*  TAB 1 — LIVE MONITORING                                                 */
/* ======================================================================= */
function getFiltered() {
  return S.atms.filter((a) =>
    (S.filters.district === "ALL" || a.district === S.filters.district) &&
    S.filters.statuses.has(a.status) &&
    S.filters.types.has(a.atm_type));
}

function renderMonitorMap() {
  const map = getMap("map1");
  if (!S.layers.cluster) {
    S.layers.cluster = L.markerClusterGroup({
      maxClusterRadius: 45, spiderfyOnMaxZoom: true,
    });
    map.addLayer(S.layers.cluster);
  }
  S.layers.cluster.clearLayers();
  S.markerById = {};
  getFiltered().forEach((a) => {
    const m = L.marker([a.lat, a.lng], { icon: atmIcon(a.status) });
    m.bindPopup(popupHtml(a), { closeButton: true });
    S.layers.cluster.addLayer(m);
    S.markerById[a.atm_id] = m;
  });
}

function renderKpis() {
  const all = S.atms;
  const online = all.filter((a) => a.status === "online").length;
  const low = all.filter((a) => a.status === "low_cash").length;
  const off = all.filter((a) => a.status === "offline").length;
  const txns = all.reduce((s, a) => s + a.daily_transactions, 0);
  const cash = all.reduce((s, a) => s + a.cash_iqd, 0);
  const onlinePct = ((online / all.length) * 100).toFixed(1);

  const cards = [
    { label: t("kpiTotal"), value: fmtNum(all.length), color: "var(--bank-navy)" },
    { label: t("kpiOnline"), value: `${onlinePct}%`, color: STATUS_COLORS.online },
    { label: t("kpiLowCash"), value: fmtNum(low), color: STATUS_COLORS.low_cash },
    { label: t("kpiOffline"), value: fmtNum(off), color: STATUS_COLORS.offline },
    { label: t("kpiTxns"), value: fmtNum(txns), color: "var(--bank-blue)" },
    { label: t("kpiCash"), value: fmtIQDShort(cash), color: "var(--bank-navy)" },
  ];
  $("#kpiRow").innerHTML = cards.map((c) => `
    <div class="card kpi-card">
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-value" style="color:${c.color}">${c.value}</div>
    </div>`).join("");
}

function priorityOf(a) {
  // higher = more urgent
  if (a.status === "offline") return 100 + (100 - a.uptime_pct);
  if (a.status === "low_cash") return 70 + (20 - a.cash_level_pct);
  if (a.status === "maintenance") return 50;
  if (a.cash_level_pct < 25) return 40 + (25 - a.cash_level_pct);
  return 0;
}
function priBadge(a) {
  if (a.status === "offline") return { txt: "P1", bg: STATUS_COLORS.offline };
  if (a.status === "low_cash") return { txt: "P2", bg: STATUS_COLORS.low_cash };
  if (a.status === "maintenance") return { txt: "P3", bg: STATUS_COLORS.maintenance };
  return { txt: "P3", bg: STATUS_COLORS.low_cash };
}

function renderWorklist() {
  const items = S.atms
    .map((a) => ({ a, p: priorityOf(a) }))
    .filter((x) => x.p > 0)
    .sort((x, y) => y.p - x.p);

  $("#worklistCount").textContent = fmtNum(items.length);
  const box = $("#worklist");
  if (!items.length) {
    box.innerHTML = `<div class="text-sm text-slate-400 p-3">${t("allClear")}</div>`;
    return;
  }
  box.innerHTML = items.map(({ a }) => {
    const b = priBadge(a);
    const detail = a.fault_code
      ? a.fault_code
      : `${t("cashLevel")} ${a.cash_level_pct}%`;
    return `
      <div class="work-row" data-id="${a.atm_id}">
        <span class="pri-badge" style="background:${b.bg}">${b.txt}</span>
        <span class="dot dot-${a.status}" style="width:9px;height:9px;border-radius:9999px;background:${STATUS_COLORS[a.status]};flex:0 0 auto"></span>
        <div class="min-w-0 flex-1">
          <div class="text-sm font-semibold truncate">${localName(a.branch_name, a.branch_name_ar)}</div>
          <div class="text-xs text-slate-500 truncate">${localName(a.district, a.district_ar)} · ${t(a.status)} · ${detail}</div>
        </div>
        <span class="text-xs text-slate-400">${a.atm_id}</span>
      </div>`;
  }).join("");

  $$("#worklist .work-row").forEach((row) => {
    row.onclick = () => focusAtm(row.dataset.id);
  });
}

function focusAtm(id) {
  const a = S.atms.find((x) => x.atm_id === id);
  if (!a) return;
  switchTab("monitor");
  const map = getMap("map1");
  map.flyTo([a.lat, a.lng], 16, { duration: 0.6 });
  setTimeout(() => {
    const m = S.markerById[id];
    if (m) {
      if (S.layers.cluster.zoomToShowLayer) S.layers.cluster.zoomToShowLayer(m, () => m.openPopup());
      else m.openPopup();
    }
  }, 650);
}

function renderFilters() {
  // District select
  const sel = $("#filterDistrict");
  const cur = S.filters.district;
  const opts = [`<option value="ALL">${t("allDistricts")}</option>`]
    .concat(S.districts
      .slice()
      .sort((a, b) => a.district.localeCompare(b.district))
      .map((d) => `<option value="${d.district}">${localName(d.district, d.district_ar)}</option>`));
  sel.innerHTML = opts.join("");
  sel.value = cur;

  // Status chips
  $("#statusChips").innerHTML = STATUSES.map((s) => `
    <span class="chip ${S.filters.statuses.has(s) ? "" : "off"}" data-status="${s}">
      <span class="dot dot-${s}"></span>${t(s)}
    </span>`).join("");
  $$("#statusChips .chip").forEach((c) => {
    c.onclick = () => {
      const s = c.dataset.status;
      S.filters.statuses.has(s) ? S.filters.statuses.delete(s) : S.filters.statuses.add(s);
      renderFilters(); refreshMonitor();
    };
  });

  // Type chips
  $("#typeChips").innerHTML = TYPES.map((ty) => `
    <span class="chip ${S.filters.types.has(ty) ? "" : "off"}" data-type="${ty}">${t(ty)}</span>`).join("");
  $$("#typeChips .chip").forEach((c) => {
    c.onclick = () => {
      const ty = c.dataset.type;
      S.filters.types.has(ty) ? S.filters.types.delete(ty) : S.filters.types.add(ty);
      renderFilters(); refreshMonitor();
    };
  });

  const shown = getFiltered().length;
  $("#showingCount").textContent = `${t("showing")} ${fmtNum(shown)} ${t("of")} ${fmtNum(S.atms.length)} ${t("atms")}`;
}

function refreshMonitor() {
  renderMonitorMap();
  renderKpis();
  renderWorklist();
  const shown = getFiltered().length;
  $("#showingCount").textContent = `${t("showing")} ${fmtNum(shown)} ${t("of")} ${fmtNum(S.atms.length)} ${t("atms")}`;
}

/* --------------------------- Live simulation --------------------------- */
function tickLive() {
  const n = 1 + Math.floor(Math.random() * 2);   // 1–2 ATMs
  for (let i = 0; i < n; i++) {
    const a = S.atms[Math.floor(Math.random() * S.atms.length)];
    const roll = Math.random();
    if (a.status === "online") {
      if (roll < 0.30) { a.status = "low_cash"; a.cash_level_pct = Math.floor(Math.random() * 15) + 4; }
      else if (roll < 0.45) { a.status = "offline"; a.fault_code = "COMMS_LOSS"; }
      else { a.cash_level_pct = Math.max(5, a.cash_level_pct - Math.floor(Math.random() * 8)); }
    } else if (a.status === "low_cash") {
      if (roll < 0.5) { a.status = "online"; a.cash_level_pct = Math.floor(Math.random() * 40) + 60; a.fault_code = null; }
    } else if (a.status === "offline") {
      if (roll < 0.45) { a.status = "online"; a.fault_code = null; a.uptime_pct = +(Math.random() * 2 + 97.5).toFixed(1); }
    } else if (a.status === "maintenance") {
      if (roll < 0.4) { a.status = "online"; a.fault_code = null; }
    }
    // nudge transactions + cash value
    a.daily_transactions = Math.max(0, a.daily_transactions + Math.floor((Math.random() - 0.45) * 12));
    a.cash_iqd = Math.round((a.cash_level_pct / 100) * CFG.cashCapacity);
  }
  stampUpdated();
  if (S.activeTab === "monitor") refreshMonitor();
  if (S.activeTab === "routing") {} // route recomputed only on demand
}
function stampUpdated() {
  const d = new Date();
  const opts = { hour: "2-digit", minute: "2-digit", second: "2-digit" };
  $("#lastUpdated").textContent =
    `${t("lastUpdated")}: ${d.toLocaleTimeString(S.lang === "ar" ? "ar-IQ" : "en-GB", opts)}`;
}

/* ======================================================================= */
/*  TAB 2 — CIT ROUTING                                                     */
/* ======================================================================= */
/* Straight-line nearest-neighbour route — used as offline fallback. */
function computeRouteStraight(thresholdPct) {
  const candidates = S.atms.filter((a) => a.cash_level_pct <= thresholdPct);
  const start = [S.hub.lat, S.hub.lng];
  const remaining = candidates.slice();
  const order = [];
  let cur = start;
  while (remaining.length) {
    let bi = 0, bd = Infinity;
    remaining.forEach((a, i) => {
      const d = haversine(cur, [a.lat, a.lng]);
      if (d < bd) { bd = d; bi = i; }
    });
    const next = remaining.splice(bi, 1)[0];
    order.push({ atm: next, leg: bd });
    cur = [next.lat, next.lng];
  }
  let dist = order.reduce((s, o) => s + o.leg, 0);
  if (order.length) dist += haversine([order[order.length - 1].atm.lat, order[order.length - 1].atm.lng], start);
  const timeMin = dist / CFG.truckSpeedKmh * 60 + order.length * CFG.serviceMinPerStop;
  const cashToLoad = order.reduce((s, o) => s + (CFG.cashCapacity - o.atm.cash_iqd), 0);
  // geometry: hub -> stops -> hub, as GeoJSON LineString (lng,lat)
  const coords = [[S.hub.lng, S.hub.lat], ...order.map((o) => [o.atm.lng, o.atm.lat])];
  if (order.length) coords.push([S.hub.lng, S.hub.lat]);
  return { order, dist, timeMin, cashToLoad, geometry: { type: "LineString", coordinates: coords }, mode: "straight" };
}

/* Real road route via OSRM Trip service (optimizes stop order + road geometry,
   and returns true driving distance/time). Falls back to straight-line. */
async function computeRouteRoad(thresholdPct) {
  const candidates = S.atms.filter((a) => a.cash_level_pct <= thresholdPct);
  if (!candidates.length) {
    return { order: [], dist: 0, timeMin: 0, cashToLoad: 0, geometry: { type: "LineString", coordinates: [] }, mode: "road" };
  }
  const coords = [[S.hub.lng, S.hub.lat], ...candidates.map((a) => [a.lng, a.lat])];
  const coordStr = coords.map((c) => `${c[0].toFixed(6)},${c[1].toFixed(6)}`).join(";");
  const url = `${CFG.osrmTrip}${coordStr}?source=first&roundtrip=true&geometries=geojson&overview=full`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.code !== "Ok" || !data.trips || !data.trips.length) throw new Error("OSRM: " + data.code);

  const trip = data.trips[0];
  const N = coords.length;
  const optimized = new Array(N);                 // optimized[pos] = input index
  data.waypoints.forEach((wp, inputIdx) => { optimized[wp.waypoint_index] = inputIdx; });

  const order = [];
  for (let pos = 1; pos < N; pos++) {
    const inputIdx = optimized[pos];
    const atm = candidates[inputIdx - 1];         // input 0 is the hub
    const legKm = trip.legs[pos - 1] ? trip.legs[pos - 1].distance / 1000 : 0;
    order.push({ atm, leg: legKm });
  }
  const dist = trip.distance / 1000;
  const timeMin = trip.duration / 60 + order.length * CFG.serviceMinPerStop;
  const cashToLoad = order.reduce((s, o) => s + (CFG.cashCapacity - o.atm.cash_iqd), 0);
  return { order, dist, timeMin, cashToLoad, geometry: trip.geometry, mode: "road" };
}

async function renderRouting() {
  const map = getMap("map2");
  stopVehicleSim();                               // reset any running truck
  const thr = +$("#thresholdSlider").value;
  $("#thresholdVal").textContent = `${thr}%`;

  // loading state on the button
  const btn = $("#recomputeBtn");
  btn.disabled = true; btn.textContent = t("computing");

  let r;
  try { r = await computeRouteRoad(thr); }
  catch (e) { r = computeRouteStraight(thr); }    // offline / OSRM error → fallback
  S.lastRoute = r;

  btn.disabled = false; btn.textContent = t("recompute");

  // clear old layers
  ["routeLine", "routeMarkers"].forEach((k) => {
    if (S.layers[k]) { map.removeLayer(S.layers[k]); S.layers[k] = null; }
  });
  const group = L.layerGroup().addTo(map);
  S.layers.routeMarkers = group;

  // hub marker
  L.marker([S.hub.lat, S.hub.lng], {
    icon: L.divIcon({ className: "", html: `<div class="hub-marker">★</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
  }).bindPopup(`<div class="popup-title">${localName(S.hub.props.name, S.hub.props.name_ar)}</div>
    <div class="popup-sub">${localName(S.hub.props.address, S.hub.props.address_ar)}</div>`).addTo(group);

  // route line — follows real roads when mode === 'road'
  if (r.geometry && r.geometry.coordinates.length) {
    S.layers.routeLine = L.geoJSON(r.geometry, {
      style: { color: "#2563eb", weight: 4, opacity: 0.85,
               dashArray: r.mode === "road" ? null : "6 6" },
    }).addTo(map);
  }

  // numbered stop markers
  r.order.forEach((o, i) => {
    L.marker([o.atm.lat, o.atm.lng], {
      icon: L.divIcon({
        className: "",
        html: `<div class="site-marker" style="background:rgba(245,158,11,.2);border-color:#f59e0b;color:#b45309">${i + 1}</div>`,
        iconSize: [26, 26], iconAnchor: [13, 13],
      }),
    }).bindPopup(`<div class="popup-title">${i + 1}. ${localName(o.atm.branch_name, o.atm.branch_name_ar)}</div>
      <div class="popup-sub">${o.atm.atm_id}</div>
      <div class="popup-row"><span>${t("cashLevel")}</span><span>${o.atm.cash_level_pct}%</span></div>
      <div class="popup-row"><span>${t("cashToLoad")}</span><span>${fmtNum(CFG.cashCapacity - o.atm.cash_iqd)}</span></div>`).addTo(group);
  });

  if (r.order.length && S.layers.routeLine) map.fitBounds(S.layers.routeLine.getBounds().pad(0.2));
  else map.setView(CFG.center, CFG.zoom);

  // summary cards
  const hrs = Math.floor(r.timeMin / 60), mins = Math.round(r.timeMin % 60);
  const timeStr = hrs > 0 ? `${hrs} ${t("hr")} ${mins} ${t("min")}` : `${mins} ${t("min")}`;
  $("#routeStops").textContent = fmtNum(r.order.length);
  $("#routeDistance").textContent = `${r.dist.toFixed(1)} ${t("km")}`;
  $("#routeTime").textContent = r.order.length ? timeStr : "—";
  $("#routeCash").textContent = fmtIQDShort(r.cashToLoad);
  $("#routeMode").textContent = r.mode === "road" ? t("modeRoad") : t("modeStraight");

  // vehicle tracking controls
  $("#trackBtn").disabled = !r.order.length;
  resetVehiclePanel();

  // ordered stop list
  const list = $("#stopList");
  if (!r.order.length) {
    list.innerHTML = `<div class="text-sm text-slate-400 p-3">${t("noStops")}</div>`;
  } else {
    list.innerHTML = r.order.map((o, i) => `
      <div class="work-row" id="stoprow-${i}" data-lat="${o.atm.lat}" data-lng="${o.atm.lng}">
        <span class="pri-badge" id="stoppri-${i}" style="background:var(--bank-blue)">${i + 1}</span>
        <div class="min-w-0 flex-1">
          <div class="text-sm font-semibold truncate">${localName(o.atm.branch_name, o.atm.branch_name_ar)}</div>
          <div class="text-xs text-slate-500 truncate">${localName(o.atm.district, o.atm.district_ar)} · ${t("cashLevel")} ${o.atm.cash_level_pct}% · ${o.leg.toFixed(1)} ${t("km")}</div>
        </div>
        <span class="text-xs text-slate-400">+${fmtNum(CFG.cashCapacity - o.atm.cash_iqd)}</span>
      </div>`).join("");
    $$("#stopList .work-row").forEach((row) => {
      row.onclick = () => map.flyTo([+row.dataset.lat, +row.dataset.lng], 16, { duration: 0.6 });
    });
  }
}

/* ---------------- Vehicle tracking simulation -------------------------- *
 * Animates a truck along the planned road geometry. Demonstrates how a real
 * deployment verifies adherence: live GPS vs planned route + geofence arrival
 * detection at each ATM, cross-checked against the ATM's own refill event.    */
function resetVehiclePanel() {
  S.vehVisited = new Set();
  $("#trackBtn").textContent = t("trackVehicle");
  $("#vehProgress").style.width = "0%";
  $("#vehStops").textContent = `0 / ${S.lastRoute ? S.lastRoute.order.length : 0}`;
  $("#vehStatus").textContent = "—";
  $("#vehStatus").style.color = "var(--slate-500)";
  $("#vehLog").innerHTML = "";
}
function stopVehicleSim() {
  if (S.vehTimer) { clearInterval(S.vehTimer); S.vehTimer = null; }
  if (S.vehMarker) { getMap("map2").removeLayer(S.vehMarker); S.vehMarker = null; }
}
function startVehicleSim() {
  const r = S.lastRoute;
  if (!r || !r.order.length || !r.geometry.coordinates.length) return;
  stopVehicleSim();
  resetVehiclePanel();
  const map = getMap("map2");
  const path = r.geometry.coordinates.map((c) => [c[1], c[0]]); // [lat,lng]
  const stride = Math.max(1, Math.round(path.length / 450));    // ~25s total
  let idx = 0;
  const simStart = REF_CLOCK();

  S.vehMarker = L.marker(path[0], {
    icon: L.divIcon({ className: "", html: `<div class="veh-marker">🚚</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
    zIndexOffset: 1000,
  }).addTo(map);

  $("#vehStatus").textContent = t("onRoute");
  $("#vehStatus").style.color = "var(--st-online)";

  S.vehTimer = setInterval(() => {
    idx = Math.min(idx + stride, path.length - 1);
    const pos = path[idx];
    S.vehMarker.setLatLng(pos);
    $("#vehProgress").style.width = `${Math.round((idx / (path.length - 1)) * 100)}%`;

    // geofence arrival detection (within ~180 m of a planned stop)
    r.order.forEach((o, i) => {
      if (S.vehVisited.has(i)) return;
      if (haversine(pos, [o.atm.lat, o.atm.lng]) < 0.18) {
        S.vehVisited.add(i);
        const clock = fmtClock(simStart + S.vehVisited.size * 1);
        const pri = $(`#stoppri-${i}`);
        if (pri) { pri.style.background = "var(--st-online)"; pri.textContent = "✓"; }
        $("#vehStops").textContent = `${S.vehVisited.size} / ${r.order.length}`;
        const li = document.createElement("div");
        li.className = "text-xs text-slate-600 py-0.5";
        li.innerHTML = `<span style="color:var(--st-online)">✓</span> ${t("arrived")} #${i + 1} — ${localName(o.atm.branch_name, o.atm.branch_name_ar)} · ${clock}`;
        $("#vehLog").prepend(li);
      }
    });

    if (idx >= path.length - 1) {
      clearInterval(S.vehTimer); S.vehTimer = null;
      $("#vehStatus").textContent = t("completed");
      $("#vehStatus").style.color = "var(--bank-blue)";
      $("#trackBtn").textContent = t("trackVehicle");
    }
  }, 55);

  $("#trackBtn").textContent = t("stopTracking");
}
function toggleVehicleSim() {
  if (S.vehTimer) { stopVehicleSim(); resetVehiclePanel(); }
  else startVehicleSim();
}
function REF_CLOCK() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function fmtClock(totalMin) {
  const h = Math.floor((totalMin % (24 * 60)) / 60), m = Math.round(totalMin % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/* ======================================================================= */
/*  TAB 3 — COVERAGE & SITE SELECTION                                       */
/* ======================================================================= */
function networkAvgPer10k() {
  const totA = S.districts.reduce((s, d) => s + d.atm_count, 0);
  const totP = S.districts.reduce((s, d) => s + d.population, 0);
  return (totA / totP) * 10000;
}
function coverageColor(v, min, max) {
  const t01 = max === min ? 0.5 : (v - min) / (max - min);
  // red -> amber -> yellow -> light green -> green
  const stops = [
    [0.0, [220, 38, 38]], [0.25, [245, 158, 11]], [0.5, [253, 224, 71]],
    [0.75, [134, 239, 172]], [1.0, [22, 163, 74]],
  ];
  let lo = stops[0], hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t01 >= stops[i][0] && t01 <= stops[i + 1][0]) { lo = stops[i]; hi = stops[i + 1]; break; }
  }
  const f = (t01 - lo[0]) / (hi[0] - lo[0] || 1);
  const c = lo[1].map((ch, i) => Math.round(ch + (hi[1][i] - ch) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function renderCoverage() {
  const map = getMap("map3");
  const avg = networkAvgPer10k();
  const vals = S.districts.map((d) => d.atms_per_10k);
  const min = Math.min(...vals), max = Math.max(...vals);

  // clear old
  ["coverageLayer", "siteLayer"].forEach((k) => {
    if (S.layers[k]) { map.removeLayer(S.layers[k]); S.layers[k] = null; }
  });

  // choropleth polygons
  const cov = L.layerGroup().addTo(map);
  S.layers.coverageLayer = cov;
  S.districtPolys.forEach((f) => {
    const p = f.properties;
    const poly = L.geoJSON(f, {
      style: {
        color: "#ffffff", weight: 1.5, fillOpacity: 0.55,
        fillColor: coverageColor(p.atms_per_10k, min, max),
      },
    });
    const perCapita = Math.round(p.population / p.atm_count);
    poly.bindPopup(`
      <div class="popup-title">${localName(p.district, p.district_ar)}</div>
      <div class="popup-row"><span>${t("population")}</span><span>${fmtNum(p.population)}</span></div>
      <div class="popup-row"><span>${t("atms")}</span><span>${fmtNum(p.atm_count)}</span></div>
      <div class="popup-row"><span>${t("perDistrict")}</span><span>${p.atms_per_10k}</span></div>
      <div class="popup-row"><span>${t("perCapita")}</span><span>${fmtNum(perCapita)} ${t("residents")}</span></div>`);
    poly.addTo(cov);
  });
  map.setView(CFG.center, CFG.zoom);

  // underserved list (below network average, ascending)
  const under = S.districts
    .filter((d) => d.atms_per_10k < avg)
    .sort((a, b) => a.atms_per_10k - b.atms_per_10k);

  $("#networkAvg").textContent = `${avg.toFixed(2)} ${t("perDistrict")}`;
  $("#underservedList").innerHTML = under.map((d) => {
    const perCapita = Math.round(d.population / d.atm_count);
    const gapPct = (((avg - d.atms_per_10k) / avg) * 100).toFixed(0);
    return `
      <div class="work-row" data-lat="${d.center_lat}" data-lng="${d.center_lng}">
        <span class="pri-badge" style="background:${coverageColor(d.atms_per_10k, min, max)}">${d.atms_per_10k}</span>
        <div class="min-w-0 flex-1">
          <div class="text-sm font-semibold truncate">${localName(d.district, d.district_ar)}</div>
          <div class="text-xs text-slate-500 truncate">${fmtNum(d.population)} ${t("residents")} · ${fmtNum(d.atm_count)} ${t("atms")} · 1:${fmtNum(perCapita)}</div>
        </div>
        <span class="text-xs font-semibold" style="color:${STATUS_COLORS.offline}">−${gapPct}%</span>
      </div>`;
  }).join("");
  $$("#underservedList .work-row").forEach((row) => {
    row.onclick = () => map.flyTo([+row.dataset.lat, +row.dataset.lng], 14, { duration: 0.6 });
  });

  // suggested new sites
  const sites = L.layerGroup();
  S.layers.siteLayer = sites;
  let totalSuggested = 0;
  under.forEach((d) => {
    const target = Math.round((d.population / 10000) * avg);
    const need = Math.max(1, target - d.atm_count);
    totalSuggested += need;
    for (let i = 0; i < need; i++) {
      const ang = (2 * Math.PI * i) / need;
      const dlat = (0.012 * Math.sin(ang));
      const dlng = (0.014 * Math.cos(ang));
      L.marker([d.center_lat + dlat, d.center_lng + dlng], {
        icon: L.divIcon({ className: "", html: `<div class="site-marker">+</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
      }).bindPopup(`<div class="popup-title">${t("suggestedSite")}</div>
        <div class="popup-sub">${localName(d.district, d.district_ar)}</div>`).addTo(sites);
    }
  });
  if (S.showSites) sites.addTo(map);

  // insight text — worst district
  if (under.length) {
    const w = under[0];
    const perCapita = Math.round(w.population / w.atm_count);
    const target = Math.round((w.population / 10000) * avg);
    const need = Math.max(1, target - w.atm_count);
    const insight = S.lang === "ar"
      ? `منطقة ${w.district_ar} فيها ${fmtNum(w.atm_count)} صرافات تخدم ~${fmtNum(w.population)} نسمة (صراف واحد لكل ${fmtNum(perCapita)}) — ${t("coverageBelow")}. نوصي بإضافة ${fmtNum(need)} مواقع جديدة. إجمالي المقترح عبر الشبكة: ${fmtNum(totalSuggested)} موقعًا.`
      : `${w.district} has ${fmtNum(w.atm_count)} ATMs serving ~${fmtNum(w.population)} residents (1 per ${fmtNum(perCapita)}) — ${t("coverageBelow")}. Recommend ${fmtNum(need)} new sites here. Across all underserved districts: ${fmtNum(totalSuggested)} suggested sites.`;
    $("#coverageInsight").textContent = insight;
  } else {
    $("#coverageInsight").textContent = "";
  }
}

/* ======================================================================= */
/*  Tabs, language, init                                                    */
/* ======================================================================= */
function switchTab(name) {
  S.activeTab = name;
  ["monitor", "routing", "coverage"].forEach((n) => {
    $(`#panel-${n}`).classList.toggle("hidden", n !== name);
    $(`#tab-${n}`).classList.toggle("active", n === name);
  });
  if (name === "monitor") { refreshMonitor(); setTimeout(() => getMap("map1").invalidateSize(), 60); }
  if (name === "routing") { renderRouting(); setTimeout(() => getMap("map2").invalidateSize(), 60); }
  if (name === "coverage") { renderCoverage(); setTimeout(() => getMap("map3").invalidateSize(), 60); }
}

function applyI18n() {
  const L = I18N[S.lang];
  document.body.dir = L.dir;
  document.documentElement.lang = S.lang;
  $$("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $("#langBtn").textContent = t("langToggle");
}

function setLang(lang) {
  S.lang = lang;
  applyI18n();
  stampUpdated();
  renderFilters();
  switchTab(S.activeTab);   // re-render active tab with new language
}

async function init() {
  applyI18n();
  try {
    await loadData();
  } catch (e) {
    $("#loading").innerHTML =
      `<div class="text-red-600 text-sm max-w-sm text-center px-6">Failed to load data files. Run via a local server (see README): <code>python -m http.server</code>.<br><br>${e}</div>`;
    return;
  }

  // wire controls
  $("#langBtn").onclick = () => setLang(S.lang === "en" ? "ar" : "en");
  $$(".tab-btn").forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
  $("#filterDistrict").onchange = (e) => { S.filters.district = e.target.value; refreshMonitor(); renderFilters(); };
  $("#resetFilters").onclick = () => {
    S.filters = { district: "ALL", statuses: new Set(STATUSES), types: new Set(TYPES) };
    renderFilters(); refreshMonitor();
  };
  $("#thresholdSlider").oninput = () => { $("#thresholdVal").textContent = `${$("#thresholdSlider").value}%`; };
  $("#recomputeBtn").onclick = renderRouting;
  $("#trackBtn").onclick = toggleVehicleSim;
  $("#showSitesToggle").onchange = (e) => { S.showSites = e.target.checked; renderCoverage(); };

  // initial render
  renderFilters();
  switchTab("monitor");
  stampUpdated();

  // live simulation
  setInterval(tickLive, CFG.liveIntervalMs);

  // hide loader
  $("#loading").style.display = "none";
}

document.addEventListener("DOMContentLoaded", init);
