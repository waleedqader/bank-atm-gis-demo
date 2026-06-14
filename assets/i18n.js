/* =========================================================================
   i18n.js — EN/AR dictionary for the Bank ATM GIS demo.
   All user-facing strings live here so the UI can be fully translated.
   ========================================================================= */
const I18N = {
  en: {
    dir: "ltr",
    appTitle: "Bank ATM Network",
    appSubtitle: "GIS Monitoring & Optimization",
    demoBadge: "DEMO — Synthetic data, not affiliated with any institution.",
    lastUpdated: "Last updated",
    live: "LIVE",
    langToggle: "العربية",

    // Tabs
    tabMonitor: "Live Monitoring",
    tabRouting: "CIT Routing",
    tabCoverage: "Coverage & Site Selection",

    // KPIs
    kpiTotal: "Total ATMs",
    kpiOnline: "Online",
    kpiLowCash: "Low-Cash Alerts",
    kpiOffline: "Offline",
    kpiTxns: "Daily Transactions",
    kpiCash: "Cash in Network",

    // Filters
    filters: "Filters",
    district: "District",
    allDistricts: "All districts",
    status: "Status",
    type: "ATM Type",
    reset: "Reset",
    showing: "Showing",
    of: "of",
    atms: "ATMs",

    // Status labels
    online: "Online",
    offline: "Offline",
    low_cash: "Low Cash",
    maintenance: "Maintenance",

    // Types
    branch: "Branch",
    standalone: "Standalone",
    mall_kiosk: "Mall Kiosk",

    // Worklist
    worklist: "Operations Worklist",
    worklistHint: "ATMs needing attention, highest priority first",
    allClear: "All clear — no ATMs need attention.",
    priority: "Priority",

    // Popup / details
    terminal: "Terminal",
    cashLevel: "Cash Level",
    transactions: "Daily Txns",
    uptime: "Uptime",
    fault: "Fault",
    lastRefill: "Last Refill",
    lastTxn: "Last Txn",
    installed: "Installed",
    noFault: "None",

    // Routing
    routingTitle: "Cash-in-Transit Route Planner",
    routingIntro:
      "Plan an optimized refill run from the central depot through every ATM below the cash threshold. Lower trips, prevent cash-outs.",
    threshold: "Cash threshold",
    recompute: "Recompute Route",
    routeSummary: "Route Summary",
    stops: "Stops",
    totalDistance: "Total Distance",
    estTime: "Estimated Time",
    cashToLoad: "Cash to Load",
    depot: "Central Cash Depot",
    noStops: "No ATMs below the threshold — nothing to refill.",
    km: "km",
    min: "min",
    hr: "hr",
    stopOrder: "Refill Order",
    routeNote:
      "Route order & road geometry optimized on the real Erbil street network (OSRM). Service time ≈ 12 min/stop added to driving time.",
    computing: "Computing route…",
    modeRoad: "Real road network",
    modeStraight: "Straight-line (offline)",
    routeModeLabel: "Routing",

    // Vehicle tracking
    vehicleTracking: "Vehicle Tracking",
    trackVehicle: "▶ Track vehicle (demo)",
    stopTracking: "■ Stop tracking",
    onRoute: "On planned route",
    completed: "Run completed",
    progress: "Progress",
    stopsVisited: "Stops confirmed",
    arrived: "Arrived at stop",
    trackNote:
      "Demo: truck follows the planned route. In production this overlays the live CIT vehicle GPS, auto-logs each arrival by geofence, and cross-checks it against the ATM's own cash-refill event.",

    // Coverage
    coverageTitle: "Network Coverage & Site Selection",
    coverageIntro:
      "District coverage measured as ATMs per 10,000 residents. Underserved districts are candidates for new sites.",
    networkAvg: "Network Average",
    perDistrict: "ATMs per 10k residents",
    underserved: "Underserved Districts",
    recommended: "Recommended New Sites",
    showSites: "Show suggested sites",
    population: "Population",
    densityLow: "Low",
    densityHigh: "High",
    insight: "Insight",
    suggestedSite: "Suggested ATM site",
    coverageBelow: "below network average",
    coverageAbove: "above network average",

    // Misc
    loading: "Loading ATM network…",
    perCapita: "1 ATM per",
    residents: "residents",
  },

  ar: {
    dir: "rtl",
    appTitle: "شبكة صرافات البنك",
    appSubtitle: "المراقبة الجغرافية والتحسين",
    demoBadge: "نسخة تجريبية — بيانات اصطناعية، غير تابعة لأي مؤسسة.",
    lastUpdated: "آخر تحديث",
    live: "مباشر",
    langToggle: "English",

    tabMonitor: "المراقبة المباشرة",
    tabRouting: "نقل النقد",
    tabCoverage: "التغطية واختيار المواقع",

    kpiTotal: "إجمالي الصرافات",
    kpiOnline: "تعمل",
    kpiLowCash: "تنبيهات نقص النقد",
    kpiOffline: "متوقفة",
    kpiTxns: "العمليات اليومية",
    kpiCash: "النقد في الشبكة",

    filters: "عوامل التصفية",
    district: "المنطقة",
    allDistricts: "كل المناطق",
    status: "الحالة",
    type: "نوع الصراف",
    reset: "إعادة تعيين",
    showing: "عرض",
    of: "من",
    atms: "صرافات",

    online: "تعمل",
    offline: "متوقفة",
    low_cash: "نقص نقد",
    maintenance: "صيانة",

    branch: "فرع",
    standalone: "مستقل",
    mall_kiosk: "كشك مول",

    worklist: "قائمة مهام التشغيل",
    worklistHint: "صرافات تحتاج إلى تدخل، الأولوية الأعلى أولاً",
    allClear: "كل شيء على ما يرام — لا توجد صرافات تحتاج إلى تدخل.",
    priority: "الأولوية",

    terminal: "الطرفية",
    cashLevel: "مستوى النقد",
    transactions: "العمليات اليومية",
    uptime: "نسبة التشغيل",
    fault: "العطل",
    lastRefill: "آخر تعبئة",
    lastTxn: "آخر عملية",
    installed: "تاريخ التركيب",
    noFault: "لا يوجد",

    routingTitle: "مخطط مسار نقل النقد",
    routingIntro:
      "خطط لجولة تعبئة محسّنة من المستودع المركزي عبر كل صراف دون حد النقد. رحلات أقل ومنع نفاد النقد.",
    threshold: "حد النقد",
    recompute: "إعادة حساب المسار",
    routeSummary: "ملخص المسار",
    stops: "المحطات",
    totalDistance: "المسافة الإجمالية",
    estTime: "الوقت المقدّر",
    cashToLoad: "النقد المطلوب تحميله",
    depot: "المستودع المركزي للنقد",
    noStops: "لا توجد صرافات دون الحد — لا حاجة للتعبئة.",
    km: "كم",
    min: "دقيقة",
    hr: "ساعة",
    stopOrder: "ترتيب التعبئة",
    routeNote:
      "ترتيب المحطات وخط المسار محسّنان على شبكة شوارع أربيل الحقيقية (OSRM). يُضاف زمن خدمة ≈ 12 دقيقة لكل محطة إلى زمن القيادة.",
    computing: "جارٍ حساب المسار…",
    modeRoad: "شبكة طرق حقيقية",
    modeStraight: "خط مستقيم (دون اتصال)",
    routeModeLabel: "التوجيه",

    // Vehicle tracking
    vehicleTracking: "تتبّع السيارة",
    trackVehicle: "▶ تتبّع السيارة (عرض)",
    stopTracking: "■ إيقاف التتبّع",
    onRoute: "ملتزمة بالمسار المخطّط",
    completed: "اكتملت الجولة",
    progress: "التقدّم",
    stopsVisited: "المحطات المؤكّدة",
    arrived: "وصلت المحطة",
    trackNote:
      "عرض توضيحي: السيارة تتبع المسار المخطّط. في النسخة الحقيقية يُعرض موقع سيارة النقل المباشر عبر GPS، ويُسجَّل كل وصول تلقائياً عبر السياج الجغرافي، ويُطابق مع حدث تعبئة الصرّاف نفسه.",

    coverageTitle: "تغطية الشبكة واختيار المواقع",
    coverageIntro:
      "تُقاس التغطية بعدد الصرافات لكل 10٬000 نسمة. المناطق ضعيفة التغطية مرشحة لمواقع جديدة.",
    networkAvg: "متوسط الشبكة",
    perDistrict: "صرافات لكل 10 آلاف نسمة",
    underserved: "المناطق ضعيفة التغطية",
    recommended: "المواقع الجديدة الموصى بها",
    showSites: "إظهار المواقع المقترحة",
    population: "عدد السكان",
    densityLow: "منخفض",
    densityHigh: "مرتفع",
    insight: "ملاحظة",
    suggestedSite: "موقع صراف مقترح",
    coverageBelow: "دون متوسط الشبكة",
    coverageAbove: "فوق متوسط الشبكة",

    loading: "جارٍ تحميل شبكة الصرافات…",
    perCapita: "صراف واحد لكل",
    residents: "نسمة",
  },
};
