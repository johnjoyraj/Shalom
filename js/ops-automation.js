/**
 * Shalom Kerala Stores — Operations, Plans & Reminders Automation Engine
 * Implements the Master Business & Automation Blueprint (v1.1, 2 Dec 2026):
 *  - Continuous Store Hours: Mon-Sat 10:00 AM - 8:30 PM (Sunday Closed)
 *  - Daily Staff Checklists (Opening / During-Shift / Closing) + Escalations
 *  - Automated Scheduled Reminders + Browser Notifications + WhatsApp Handoff
 *  - Expiry & Batch Control (FEFO, 30/14/7/2-day alerts, Isolation & Disposal)
 *  - Essential Products & Reorder Thresholds -> Auto Purchase Suggestions
 *  - Shift Cash Handover & Variance Reconciliation Log
 *  - 14-Day Action Plan, Christmas 2026 Campaign & Implementation Roadmap
 */
(function (global) {
  const FIREBASE_BASE_URL = "https://adonaibroadcast-11095.firebaseio.com";
  const STORE_WHATSAPP = "917379325499";

  const OPS_KEYS = {
    CHECKLISTS: "shalom_ops_checklists_v1",
    ROSTER: "shalom_ops_roster_v1",
    REMINDERS: "shalom_ops_reminders_v1",
    REMINDER_LOGS: "shalom_ops_reminder_logs_v1",
    EXPIRY: "shalom_ops_expiry_v1",
    THRESHOLDS: "shalom_ops_thresholds_v1",
    HANDOVERS: "shalom_ops_cash_handover_v1",
    PLANS: "shalom_ops_plans_v1",
    OWNER_REVIEW: "shalom_ops_owner_review_v1"
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn("[OpsAutomation] localStorage write error:", key, e);
      return false;
    }
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function nowHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function dayOfWeek() {
    // 0 = Sun, 1 = Mon ... 6 = Sat
    return new Date().getDay();
  }

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtCurrency(n) {
    return "₹" + (Number(n) || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  async function syncNodeToCloud(node, data) {
    try {
      await fetch(`${FIREBASE_BASE_URL}/ops_automation/${node}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
    } catch (e) {}
    try {
      await fetch("/api/ops/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ node, data, updatedAt: new Date().toISOString() })
      });
    } catch (e) {}
  }

  // =========================================================================
  // 1. STORE TIMINGS & STAFF DUTY ROSTER (BLUEPRINT SEC 3, 6, 26)
  // =========================================================================
  const STORE_HOURS = {
    weekdays: "Mon–Sat: 10:00 AM – 8:30 PM (Continuous, no midday break)",
    sunday: "Sunday: Closed",
    openHHMM: "10:00",
    closeHHMM: "20:30"
  };

  const DEFAULT_ROSTER = {
    Monday:    { opening: "Anjana", billing: "Anjana", stockCheck: "Suresh", expiryCheck: "Ramesh", closing: "Suresh", off: "None" },
    Tuesday:   { opening: "Suresh", billing: "Suresh", stockCheck: "Ramesh", expiryCheck: "Anjana", closing: "Anjana", off: "None" },
    Wednesday: { opening: "Ramesh", billing: "Anjana", stockCheck: "Anjana", expiryCheck: "Suresh", closing: "Suresh", off: "None" },
    Thursday:  { opening: "Anjana", billing: "Suresh", stockCheck: "Suresh", expiryCheck: "Ramesh", closing: "Ramesh", off: "None" },
    Friday:    { opening: "Suresh", billing: "Anjana", stockCheck: "Ramesh", expiryCheck: "Anjana", closing: "Anjana", off: "None" },
    Saturday:  { opening: "Ramesh", billing: "Suresh", stockCheck: "Anjana", expiryCheck: "Suresh", closing: "Suresh", off: "None" },
    Sunday:    { opening: "Closed", billing: "Closed", stockCheck: "Closed", expiryCheck: "Closed", closing: "Closed", off: "All (Store Closed)" }
  };

  function getRoster() {
    const saved = readJSON(OPS_KEYS.ROSTER, null);
    if (!saved || typeof saved !== "object") {
      writeJSON(OPS_KEYS.ROSTER, DEFAULT_ROSTER);
      return JSON.parse(JSON.stringify(DEFAULT_ROSTER));
    }
    return saved;
  }

  function saveRoster(roster) {
    writeJSON(OPS_KEYS.ROSTER, roster);
    syncNodeToCloud("roster", roster);
    return roster;
  }

  function getTodayRoster() {
    const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const dayName = names[dayOfWeek()];
    const roster = getRoster();
    return { dayName, ...(roster[dayName] || DEFAULT_ROSTER[dayName]) };
  }

  // =========================================================================
  // 2. DAILY STAFF CHECKLISTS (BLUEPRINT SEC 15)
  // =========================================================================
  const CHECKLIST_TEMPLATES = {
    opening: [
      { id: "open-1", text: "Open shop on time (10:00 AM); lights, cleanliness & display ready" },
      { id: "open-2", text: "Check billing phone/computer, internet, printer & barcode scanner" },
      { id: "open-3", text: "Confirm opening cash float and record it" },
      { id: "open-4", text: "Review pending WhatsApp/online orders and customer commitments" },
      { id: "open-5", text: "Check essential fresh products (banana, kappa, coconut, shallots) & stock-outs" },
      { id: "open-6", text: "Verify expired/damaged/held products are NOT displayed for sale" },
      { id: "open-7", text: "Report any problems to the owner before promising availability" }
    ],
    during: [
      { id: "shift-1", text: "Bill every sale through the approved POS app (no unrecorded sales)" },
      { id: "shift-2", text: "Confirm item, unit, quantity & price politely before finalising" },
      { id: "shift-3", text: "Use barcode scanning where available & verify scanned variant" },
      { id: "shift-4", text: "Keep customer area and shelves orderly & clean" },
      { id: "shift-5", text: "Record customer complaints and escalate unresolved matters to owner" },
      { id: "shift-6", text: "Record goods received, damaged goods & stock discrepancies" }
    ],
    closing: [
      { id: "close-1", text: "Complete shift cash count and payment-mode (Cash/UPI) reconciliation" },
      { id: "close-2", text: "Hand over cash to owner and record acknowledgement" },
      { id: "close-3", text: "Review pending orders, reservations & customer callbacks" },
      { id: "close-4", text: "Complete assigned daily stock / expiry checks" },
      { id: "close-5", text: "Record damaged, expired, returned or wasted products" },
      { id: "close-6", text: "Submit checklist and log explanation for any incomplete task" },
      { id: "close-7", text: "Secure shop shutters, cash drawer & devices (8:30 PM)" }
    ]
  };

  function getDayChecklists(dateStr = todayISO()) {
    const all = readJSON(OPS_KEYS.CHECKLISTS, {});
    if (!all[dateStr]) {
      all[dateStr] = {
        date: dateStr,
        items: {}, // itemId -> { done, by, at, note }
        escalationNote: "",
        submittedAt: null,
        submittedBy: ""
      };
      writeJSON(OPS_KEYS.CHECKLISTS, all);
    }
    return all[dateStr];
  }

  function toggleChecklistItem(itemId, staffName, done, note = "", dateStr = todayISO()) {
    const all = readJSON(OPS_KEYS.CHECKLISTS, {});
    const day = all[dateStr] || { date: dateStr, items: {}, escalationNote: "", submittedAt: null, submittedBy: "" };
    day.items[itemId] = {
      done: Boolean(done),
      by: staffName || "Staff",
      at: new Date().toISOString(),
      note: note || (day.items[itemId] ? day.items[itemId].note : "")
    };
    all[dateStr] = day;
    writeJSON(OPS_KEYS.CHECKLISTS, all);
    syncNodeToCloud(`checklists/${dateStr}`, day);
    return day;
  }

  function saveChecklistEscalation(note, staffName, dateStr = todayISO()) {
    const all = readJSON(OPS_KEYS.CHECKLISTS, {});
    const day = all[dateStr] || { date: dateStr, items: {}, escalationNote: "", submittedAt: null, submittedBy: "" };
    day.escalationNote = String(note || "").trim();
    day.submittedAt = new Date().toISOString();
    day.submittedBy = staffName || "Staff";
    all[dateStr] = day;
    writeJSON(OPS_KEYS.CHECKLISTS, all);
    syncNodeToCloud(`checklists/${dateStr}`, day);
    return day;
  }

  function getChecklistStats(dateStr = todayISO()) {
    const day = getDayChecklists(dateStr);
    const allTemplates = [
      ...CHECKLIST_TEMPLATES.opening,
      ...CHECKLIST_TEMPLATES.during,
      ...CHECKLIST_TEMPLATES.closing
    ];
    const total = allTemplates.length;
    const completed = allTemplates.filter(t => day.items[t.id] && day.items[t.id].done).length;
    const sectionStats = {};
    ["opening", "during", "closing"].forEach(sec => {
      const list = CHECKLIST_TEMPLATES[sec];
      const doneCount = list.filter(t => day.items[t.id] && day.items[t.id].done).length;
      sectionStats[sec] = { total: list.length, done: doneCount };
    });
    return { total, completed, pct: total ? Math.round((completed / total) * 100) : 0, sectionStats };
  }

  // =========================================================================
  // 3. SCHEDULED AUTOMATION & REMINDERS (BLUEPRINT SEC 14 + CONTINUOUS HOURS)
  // =========================================================================
  const DEFAULT_REMINDERS = [
    {
      id: "rem-opening",
      time: "09:30",
      frequency: "mon-sat",
      title: "Opening Checklist & Float Check",
      description: "Open shop by 10:00 AM, check lights, internet, barcode scanner, opening cash float & essential stock.",
      owner: "Opening Staff",
      channel: "POS + Owner WhatsApp",
      enabled: true
    },
    {
      id: "rem-fresh-stock",
      time: "10:00",
      frequency: "mon-sat",
      title: "Fresh/Perishable & Priority Stock Count",
      description: "Count Nendran banana, kappa, coconut, small shallots & fish/seafood; flag stock-outs before promising.",
      owner: "Stock Check Staff",
      channel: "Inventory + POS",
      enabled: true
    },
    {
      id: "rem-midday-orders",
      time: "14:00",
      frequency: "mon-sat",
      title: "Mid-Day Pending Orders & Expiry Spot Check",
      description: "Review pending WhatsApp/online orders, confirm reservations & verify FEFO shelf order.",
      owner: "Billing Staff",
      channel: "POS + Dashboard",
      enabled: true
    },
    {
      id: "rem-pre-close",
      time: "20:15",
      frequency: "mon-sat",
      title: "Pre-Closing Stock & Expiry Wrap-up",
      description: "Log damaged/expired/wasted items and complete assigned daily cycle-count items.",
      owner: "Closing Staff",
      channel: "POS",
      enabled: true
    },
    {
      id: "rem-closing-cash",
      time: "20:30",
      frequency: "mon-sat",
      title: "Closing Checklist & Cash Handover Reconciliation",
      description: "Count physical cash, verify UPI settlements, submit handover to Owner & secure shop.",
      owner: "Closing Staff + Owner",
      channel: "POS + Owner WhatsApp",
      enabled: true
    },
    {
      id: "rem-escalation",
      time: "21:00",
      frequency: "mon-sat",
      title: "Daily Uncompleted Task Escalation",
      description: "Review incomplete checklist items, cash variances & unresolved customer complaints.",
      owner: "Owner (John Joy)",
      channel: "Dashboard + WhatsApp",
      enabled: true
    },
    {
      id: "rem-weekly-cycle",
      time: "10:30",
      frequency: "weekly-mon",
      title: "Weekly Cycle Count & Purchase Planning",
      description: "Review Essential Products low-stock suggestions, supplier orders, train freight & agent receipts.",
      owner: "Owner + Staff",
      channel: "Dashboard",
      enabled: true
    },
    {
      id: "rem-weekly-expiry",
      time: "18:00",
      frequency: "weekly-sat",
      title: "Weekly Expiry Review & Customer-Service Coaching",
      description: "Audit 30/14/7/2-day near-expiry batches and run 15-min staff customer-service role-play.",
      owner: "Owner + Anjana, Suresh, Ramesh",
      channel: "Dashboard",
      enabled: true
    },
    {
      id: "rem-monthly-review",
      time: "10:00",
      frequency: "monthly-1",
      title: "Monthly Business Performance & KPI Review",
      description: "Review monthly sales, gross margin, rent/salary/transport/EMI expenses, expiry loss & supplier dues.",
      owner: "Owner (John Joy)",
      channel: "Dashboard",
      enabled: true
    }
  ];

  function getReminders() {
    const saved = readJSON(OPS_KEYS.REMINDERS, null);
    if (!Array.isArray(saved) || !saved.length) {
      writeJSON(OPS_KEYS.REMINDERS, DEFAULT_REMINDERS);
      return JSON.parse(JSON.stringify(DEFAULT_REMINDERS));
    }
    return saved;
  }

  function saveReminders(list) {
    writeJSON(OPS_KEYS.REMINDERS, list);
    syncNodeToCloud("reminders", list);
    return list;
  }

  function getReminderLogs() {
    return readJSON(OPS_KEYS.REMINDER_LOGS, {});
  }

  function isReminderApplicableToday(rem) {
    if (!rem || !rem.enabled) return false;
    const dow = dayOfWeek(); // 0=Sun..6=Sat
    const dom = new Date().getDate();
    if (rem.frequency === "daily") return true;
    if (rem.frequency === "mon-sat") return dow >= 1 && dow <= 6;
    if (rem.frequency === "weekly-mon") return dow === 1;
    if (rem.frequency === "weekly-sat") return dow === 6;
    if (rem.frequency === "monthly-1") return dom === 1;
    return true;
  }

  function getDueReminders() {
    const today = todayISO();
    const curTime = nowHHMM();
    const logs = getReminderLogs();
    const todayLog = logs[today] || {};
    const reminders = getReminders();
    const nowMs = Date.now();

    return reminders.filter(rem => {
      if (!isReminderApplicableToday(rem)) return false;
      const entry = todayLog[rem.id];
      if (entry && entry.status === "done") return false;
      if (entry && entry.snoozeUntil && nowMs < entry.snoozeUntil) return false;
      return rem.time <= curTime;
    });
  }

  function markReminderStatus(remId, status, extra = {}) {
    const today = todayISO();
    const logs = getReminderLogs();
    if (!logs[today]) logs[today] = {};
    logs[today][remId] = {
      status, // "done" | "snoozed"
      updatedAt: new Date().toISOString(),
      ...extra
    };
    writeJSON(OPS_KEYS.REMINDER_LOGS, logs);
    syncNodeToCloud(`reminder_logs/${today}`, logs[today]);
    return logs[today];
  }

  function snoozeReminder(remId, minutes = 15) {
    return markReminderStatus(remId, "snoozed", {
      snoozeUntil: Date.now() + minutes * 60 * 1000
    });
  }

  function addCustomReminder({ title, time, frequency = "mon-sat", owner = "Staff", description = "" }) {
    const list = getReminders();
    const item = {
      id: `rem-custom-${Date.now()}`,
      time: time || "11:00",
      frequency,
      title: String(title || "").trim(),
      description: String(description || "").trim(),
      owner: String(owner || "Staff").trim(),
      channel: "POS + Dashboard",
      enabled: true,
      custom: true
    };
    if (!item.title) throw new Error("Reminder title is required.");
    list.push(item);
    list.sort((a, b) => a.time.localeCompare(b.time));
    return saveReminders(list);
  }

  function toggleReminderEnabled(remId) {
    const list = getReminders();
    const found = list.find(r => r.id === remId);
    if (found) found.enabled = !found.enabled;
    return saveReminders(list);
  }

  function deleteCustomReminder(remId) {
    const list = getReminders().filter(r => r.id !== remId || !r.custom);
    return saveReminders(list);
  }

  // =========================================================================
  // 4. EXPIRY & BATCH CONTROL (FEFO — BLUEPRINT SEC 9)
  // =========================================================================
  function getExpiryBatches() {
    return readJSON(OPS_KEYS.EXPIRY, []);
  }

  function saveExpiryBatches(batches) {
    writeJSON(OPS_KEYS.EXPIRY, batches);
    syncNodeToCloud("expiry_batches", batches);
    return batches;
  }

  function addExpiryBatch({ productName, sku = "", batchNo = "", expiryDate, qty = 1, unit = "pcs", notes = "" }) {
    if (!productName || !expiryDate) throw new Error("Product name and expiry date are required.");
    const batches = getExpiryBatches();
    batches.unshift({
      id: `EXP-${Date.now()}`,
      productName: String(productName).trim(),
      sku: String(sku).trim(),
      batchNo: String(batchNo || "BATCH-1").trim(),
      expiryDate,
      qty: Number(qty) || 1,
      unit: unit || "pcs",
      status: "active", // active | isolated | disposed | returned
      notes: String(notes || "").trim(),
      createdAt: new Date().toISOString()
    });
    return saveExpiryBatches(batches);
  }

  function updateExpiryStatus(batchId, newStatus) {
    const batches = getExpiryBatches();
    const item = batches.find(b => b.id === batchId);
    if (item) {
      item.status = newStatus;
      item.updatedAt = new Date().toISOString();
    }
    return saveExpiryBatches(batches);
  }

  function classifyExpiry(batch) {
    if (batch.status !== "active") return { level: batch.status, daysLeft: null, label: batch.status.toUpperCase() };
    const today = new Date(todayISO() + "T00:00:00");
    const exp = new Date(batch.expiryDate + "T00:00:00");
    const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
    if (daysLeft < 0) return { level: "expired", daysLeft, label: `EXPIRED (${Math.abs(daysLeft)}d ago)` };
    if (daysLeft <= 2) return { level: "critical", daysLeft, label: `${daysLeft}d left (2-day alert)` };
    if (daysLeft <= 7) return { level: "urgent", daysLeft, label: `${daysLeft}d left (7-day alert)` };
    if (daysLeft <= 14) return { level: "warning", daysLeft, label: `${daysLeft}d left (14-day alert)` };
    if (daysLeft <= 30) return { level: "notice", daysLeft, label: `${daysLeft}d left (30-day alert)` };
    return { level: "ok", daysLeft, label: `${daysLeft}d left` };
  }

  // =========================================================================
  // 5. ESSENTIAL PRODUCTS & LOW-STOCK REORDER SUGGESTIONS (BLUEPRINT SEC 8)
  // =========================================================================
  const DEFAULT_ESSENTIALS = [
    { id: "ess-nendran", name: "Nendran Banana (Long)", category: "Fresh Kerala Produce", minQty: 10, reorderQty: 25, unit: "kg" },
    { id: "ess-kappa", name: "Kappa / Tapioca", category: "Fresh Kerala Produce", minQty: 10, reorderQty: 25, unit: "kg" },
    { id: "ess-coconut", name: "Coconut", category: "Fresh Kerala Produce", minQty: 15, reorderQty: 40, unit: "pcs" },
    { id: "ess-shallots", name: "Small Onion / Shallots (Ulli)", category: "Fresh Kerala Produce", minQty: 5, reorderQty: 15, unit: "kg" },
    { id: "ess-matta", name: "Matta Rice (Pavizham Vadi/Unda)", category: "Rice & Grains", minQty: 10, reorderQty: 25, unit: "pkt" },
    { id: "ess-pappadam", name: "Kerala Pappadam", category: "Grocery & Essentials", minQty: 15, reorderQty: 40, unit: "pkt" },
    { id: "ess-coconutoil", name: "Coconut Oil", category: "Grocery & Essentials", minQty: 10, reorderQty: 24, unit: "ltr/pkt" },
    { id: "ess-puttupodi", name: "Puttu Podi", category: "Grocery & Essentials", minQty: 10, reorderQty: 20, unit: "pkt" }
  ];

  function getEssentialThresholds() {
    const saved = readJSON(OPS_KEYS.THRESHOLDS, null);
    if (!Array.isArray(saved) || !saved.length) {
      writeJSON(OPS_KEYS.THRESHOLDS, DEFAULT_ESSENTIALS);
      return JSON.parse(JSON.stringify(DEFAULT_ESSENTIALS));
    }
    return saved;
  }

  function saveEssentialThresholds(list) {
    writeJSON(OPS_KEYS.THRESHOLDS, list);
    syncNodeToCloud("essential_thresholds", list);
    return list;
  }

  function addEssentialThreshold({ name, category = "Kerala Essentials", minQty = 5, reorderQty = 15, unit = "pcs", productId = "" }) {
    if (!name) throw new Error("Product name is required.");
    const list = getEssentialThresholds();
    list.push({
      id: `ess-${Date.now()}`,
      productId,
      name: String(name).trim(),
      category: String(category).trim(),
      minQty: Number(minQty) || 5,
      reorderQty: Number(reorderQty) || 15,
      unit: unit || "pcs"
    });
    return saveEssentialThresholds(list);
  }

  function removeEssentialThreshold(id) {
    return saveEssentialThresholds(getEssentialThresholds().filter(x => x.id !== id));
  }

  function evaluateEssentialsAgainstLiveStock() {
    const essentials = getEssentialThresholds();
    const products = typeof SHALOM_PRODUCTS !== "undefined" && Array.isArray(SHALOM_PRODUCTS) ? SHALOM_PRODUCTS : [];

    return essentials.map(ess => {
      let matched = null;
      if (ess.productId) {
        matched = products.find(p => String(p.id) === String(ess.productId));
      }
      if (!matched) {
        const needle = ess.name.toLowerCase().split("(")[0].trim();
        const words = needle.split(/\s+/).filter(w => w.length > 2);
        matched = products.find(p => {
          const pn = (p.name || "").toLowerCase();
          return pn.includes(needle) || (words.length >= 2 && words.every(w => pn.includes(w)));
        });
      }

      let currentStock = null;
      if (matched && typeof ShalomERPCore !== "undefined") {
        currentStock = ShalomERPCore.getLiveStock(matched);
      } else if (matched) {
        currentStock = Number(matched.stock) || 0;
      }

      const needsReorder = currentStock !== null && currentStock <= ess.minQty;
      const isOut = currentStock !== null && currentStock <= 0;
      return {
        ...ess,
        matchedProductId: matched ? matched.id : null,
        matchedProductName: matched ? matched.name : null,
        currentStock,
        needsReorder,
        isOut
      };
    });
  }

  // =========================================================================
  // 6. SHIFT CASH HANDOVER & VARIANCE LOG (BLUEPRINT SEC 10)
  // =========================================================================
  function getCashHandovers() {
    return readJSON(OPS_KEYS.HANDOVERS, []);
  }

  function recordCashHandover({ staffName, shift = "Full Day (10AM-8:30PM)", openingFloat = 0, expectedCash = 0, countedCash = 0, upiTotal = 0, upiRef = "", notes = "", ownerAck = false }) {
    const list = getCashHandovers();
    const variance = Number(countedCash) - Number(expectedCash);
    const entry = {
      id: `HND-${Date.now()}`,
      date: todayISO(),
      timestamp: new Date().toISOString(),
      staffName: staffName || "Staff",
      shift,
      openingFloat: Number(openingFloat) || 0,
      expectedCash: Number(expectedCash) || 0,
      countedCash: Number(countedCash) || 0,
      variance,
      upiTotal: Number(upiTotal) || 0,
      upiRef: String(upiRef || "").trim(),
      notes: String(notes || "").trim(),
      ownerAck: Boolean(ownerAck),
      ownerAckAt: ownerAck ? new Date().toISOString() : null
    };
    list.unshift(entry);
    writeJSON(OPS_KEYS.HANDOVERS, list);
    syncNodeToCloud("cash_handovers", list.slice(0, 100));
    return entry;
  }

  function acknowledgeCashHandover(id) {
    const list = getCashHandovers();
    const item = list.find(x => x.id === id);
    if (item) {
      item.ownerAck = true;
      item.ownerAckAt = new Date().toISOString();
      writeJSON(OPS_KEYS.HANDOVERS, list);
      syncNodeToCloud("cash_handovers", list.slice(0, 100));
    }
    return list;
  }

  // =========================================================================
  // 7. 14-DAY ACTION PLAN & CHRISTMAS 2026 CAMPAIGN (BLUEPRINT SEC 23 & 27)
  // =========================================================================
  const DEFAULT_PLANS = {
    fourteenDay: [
      { id: "d1", day: "Day 1", title: "Confirm shop hours (Mon–Sat 10AM–8:30PM), staff roster (Anjana, Suresh, Ramesh) & app roles", owner: "Owner", status: "done", notes: "Hours & Ramesh added to blueprint & roster on 2 Dec 2026" },
      { id: "d2", day: "Day 2", title: "Export/back up product catalogue & current app data; check duplicates", owner: "Owner / Dev", status: "pending", notes: "" },
      { id: "d3", day: "Day 3", title: "Launch staff opening, during-shift & closing checklists", owner: "Owner", status: "in_progress", notes: "Live in Ops & POS" },
      { id: "d4", day: "Day 4", title: "Agree cash float, payment recording & daily handover form", owner: "Owner + Staff", status: "pending", notes: "" },
      { id: "d5", day: "Day 5", title: "Define Essential Products list & pilot SKU thresholds", owner: "Owner", status: "in_progress", notes: "8 starter essentials loaded" },
      { id: "d6-7", day: "Days 6–7", title: "Physically count pilot products with barcode scanner & reconcile stock", owner: "Assigned Staff", status: "pending", notes: "" },
      { id: "d8", day: "Day 8", title: "Identify expiry-sensitive categories & start Expiry/FEFO register", owner: "Staff", status: "pending", notes: "" },
      { id: "d9", day: "Day 9", title: "Train Anjana, Suresh & Ramesh in customer service & stock enquiry standard", owner: "Owner", status: "pending", notes: "" },
      { id: "d10", day: "Day 10", title: "Map WhatsApp program (whatsapp.shalomconnect.in) & Store app API flow", owner: "Dev / Owner", status: "pending", notes: "" },
      { id: "d11", day: "Day 11", title: "Test /api/stock/lookup read-only availability & stale-data fallback", owner: "Developer", status: "pending", notes: "" },
      { id: "d12", day: "Day 12", title: "Run 20–30 product WhatsApp lookup pilot test cases", owner: "Developer", status: "pending", notes: "" },
      { id: "d13", day: "Day 13", title: "Review errors, staff usability & customer response wording", owner: "Owner", status: "pending", notes: "" },
      { id: "d14", day: "Day 14", title: "Review first 2 weeks, set weekly cycle-count plan & approve Phase 5", owner: "Owner", status: "pending", notes: "" }
    ],
    christmasCampaign: [
      { id: "xmas-1", phase: "Before Launch", title: "Verify Google Business Profile ('Shalom Kerala Stores Gorakhpur') hours (10AM–8:30PM, Sun Closed) & photos", status: "pending", notes: "" },
      { id: "xmas-2", phase: "Before Launch", title: "Confirm Christmas cakes, Sadya/festive bundles, stock, margins & delivery coverage", status: "pending", notes: "" },
      { id: "xmas-3", phase: "Prepare", title: "Approve total Christmas Google Ads budget & strict daily cap", status: "pending", notes: "" },
      { id: "xmas-4", phase: "Prepare", title: "Assign staff to answer campaign calls & WhatsApp leads promptly", status: "pending", notes: "" },
      { id: "xmas-5", phase: "Launch", title: "Launch local Search + Maps campaign (Gorakhpur radius) with tracking links", status: "pending", notes: "" },
      { id: "xmas-6", phase: "Day 3–5 Review", title: "Inspect search terms, pause irrelevant traffic & check enquiry quality", status: "pending", notes: "" },
      { id: "xmas-7", phase: "Christmas Week", title: "Promote only confirmed-stock items; pause ads for sold-out products", status: "pending", notes: "" },
      { id: "xmas-8", phase: "Post-Campaign", title: "Compare ad spend vs qualified calls, WhatsApp enquiries & completed sales", status: "pending", notes: "" }
    ]
  };

  function getPlans() {
    const saved = readJSON(OPS_KEYS.PLANS, null);
    if (!saved || !saved.fourteenDay) {
      writeJSON(OPS_KEYS.PLANS, DEFAULT_PLANS);
      return JSON.parse(JSON.stringify(DEFAULT_PLANS));
    }
    return saved;
  }

  function updatePlanStep(group, stepId, status, notes) {
    const plans = getPlans();
    const list = plans[group] || [];
    const step = list.find(s => s.id === stepId);
    if (step) {
      if (status) step.status = status;
      if (notes !== undefined) step.notes = notes;
      step.updatedAt = new Date().toISOString();
    }
    writeJSON(OPS_KEYS.PLANS, plans);
    syncNodeToCloud("plans", plans);
    return plans;
  }

  // =========================================================================
  // 8. LIVE REMINDER WATCHER & WHATSAPP / DESKTOP NOTIFICATIONS
  // =========================================================================
  let watcherInterval = null;

  function buildWhatsAppReminderURL(title, bodyText) {
    const msg = encodeURIComponent(`🌴 *SHALOM KERALA STORES — OPS REMINDER*\n*${title}*\n${bodyText}\nTime: ${nowHHMM()} (${todayISO()})`);
    return `https://wa.me/${STORE_WHATSAPP}?text=${msg}`;
  }

  function requestDesktopNotificationPermission() {
    if ("Notification" in global && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }

  function notifyDesktop(title, body) {
    if ("Notification" in global && Notification.permission === "granted") {
      try {
        new Notification(`Shalom Stores: ${title}`, { body });
      } catch (e) {}
    }
  }

  function startReminderWatcher(onUpdateCallback) {
    if (watcherInterval) clearInterval(watcherInterval);
    const tick = () => {
      const due = getDueReminders();
      if (typeof onUpdateCallback === "function") onUpdateCallback(due);
    };
    tick();
    watcherInterval = setInterval(tick, 30000);
    return watcherInterval;
  }

  // =========================================================================
  // 9. HINDI TRANSLATIONS & LANGUAGE TOGGLE + POS STAFF MODAL (billing.html)
  // =========================================================================
  const OPS_LANG_KEY = "shalom_ops_lang_v1";

  function getOpsLang() {
    try {
      const v = localStorage.getItem(OPS_LANG_KEY);
      return v === "hi" ? "hi" : "en";
    } catch (e) {
      return "en";
    }
  }

  function setOpsLang(lang) {
    try {
      localStorage.setItem(OPS_LANG_KEY, lang === "hi" ? "hi" : "en");
    } catch (e) {}
    renderStaffOpsModal();
  }

  const HI_TEXT = {
    hoursWeekdays: "सोम–शनि: सुबह 10:00 – रात 8:30 (लगातार, कोई दोपहर अवकाश नहीं)",
    days: {
      Sunday: "रविवार", Monday: "सोमवार", Tuesday: "मंगलवार", Wednesday: "बुधवार",
      Thursday: "गुरुवार", Friday: "शुक्रवार", Saturday: "शनिवार"
    },
    modalTitle: "📋 दैनिक स्टोर कार्य और शिफ्ट रिमाइंडर",
    rosterLabel: "रोस्टर",
    openLabel: "खोलना",
    stockLabel: "स्टॉक",
    closeLabel: "बंद करना",
    dueTitle: "⏰ अभी देय रिमाइंडर",
    doneBtn: "✓ पूर्ण",
    snoozeBtn: "15 मिनट",
    staffLabel: "कर्मचारी",
    progressLabel: "आज की प्रगति",
    secOpening: "🌅 दुकान खोलने की चेकलिस्ट (सुबह 10:00 से पहले)",
    secDuring: "🛒 शिफ्ट के दौरान चेकलिस्ट (सुबह 10:00 – रात 8:30)",
    secClosing: "🌙 दुकान बंद करने और कैश हैंडओवर चेकलिस्ट (रात 8:30)",
    handoverTitle: "💵 त्वरित शिफ्ट कैश हैंडओवर लॉग",
    phFloat: "ओपनिंग फ्लोट ₹",
    phExpected: "अपेक्षित कैश ₹",
    phCounted: "गिना गया कैश ₹",
    phUpi: "UPI कुल ₹",
    phNotes: "नोट्स / अधूरे कार्य का कारण...",
    saveBtn: "हैंडओवर सहेजें और सबमिट करें",
    savedAlert: "✅ शिफ्ट चेकलिस्ट और कैश हैंडओवर सहेजा गया!",
    checklist: {
      "open-1": "समय पर दुकान खोलें (सुबह 10:00); लाइट, सफाई और डिस्प्ले तैयार करें",
      "open-2": "बिलिंग फोन/कंप्यूटर, इंटरनेट, प्रिंटर और बारकोड स्कैनर जांचें",
      "open-3": "ओपनिंग कैश फ्लोट की पुष्टि करें और दर्ज करें",
      "open-4": "लंबित व्हाट्सएप/ऑनलाइन ऑर्डर और ग्राहक वादों की समीक्षा करें",
      "open-5": "जरूरी ताजा उत्पाद (नेंद्रन केला, कप्पा, नारियल, छोटे प्याज) और स्टॉक-आउट जांचें",
      "open-6": "सुनिश्चित करें कि एक्सपायर/क्षतिग्रस्त उत्पाद बिक्री के लिए न रखे हों",
      "open-7": "उपलब्धता का वादा करने से पहले किसी भी समस्या की सूचना मालिक को दें",
      "shift-1": "हर बिक्री को स्वीकृत POS ऐप के माध्यम से बिल करें (बिना बिल कोई बिक्री नहीं)",
      "shift-2": "बिल फाइनल करने से पहले आइटम, यूनिट, मात्रा और कीमत विनम्रता से कन्फर्म करें",
      "shift-3": "जहां उपलब्ध हो बारकोड स्कैनिंग का उपयोग करें और सही वेरिएंट जांचें",
      "shift-4": "ग्राहक क्षेत्र और शेल्फ को साफ-सुथरा और व्यवस्थित रखें",
      "shift-5": "ग्राहक शिकायतें दर्ज करें और अनसुलझे मामले मालिक को भेजें",
      "shift-6": "प्राप्त माल, क्षतिग्रस्त सामान और स्टॉक अंतर दर्ज करें",
      "close-1": "शिफ्ट कैश गिनती और भुगतान माध्यम (कैश/UPI) मिलान पूरा करें",
      "close-2": "मालिक को कैश सौंपें और पावती दर्ज करें",
      "close-3": "लंबित ऑर्डर, रिजर्वेशन और ग्राहक कॉलबैक की समीक्षा करें",
      "close-4": "निर्धारित दैनिक स्टॉक / एक्सपायरी जांच पूरी करें",
      "close-5": "क्षतिग्रस्त, एक्सपायर, वापस या बर्बाद उत्पाद दर्ज करें",
      "close-6": "चेकलिस्ट सबमिट करें और किसी भी अधूरे कार्य का कारण लिखें",
      "close-7": "दुकान के शटर, कैश ड्रॉअर और डिवाइस सुरक्षित करें (रात 8:30)"
    },
    reminders: {
      "rem-opening": { title: "दुकान खोलने की चेकलिस्ट और फ्लोट जांच", desc: "सुबह 10:00 बजे तक दुकान खोलें, स्कैनर/प्रिंटर, ओपनिंग फ्लोट और जरूरी स्टॉक जांचें।" },
      "rem-fresh-stock": { title: "ताजा/नाशवान और मुख्य स्टॉक गिनती", desc: "नेंद्रन केला, कप्पा, नारियल, छोटे प्याज और मछली गिनें; वादे से पहले स्टॉक-आउट बताएं।" },
      "rem-midday-orders": { title: "दोपहर के लंबित ऑर्डर और एक्सपायरी जांच", desc: "लंबित व्हाट्सएप/ऑनलाइन ऑर्डर देखें और FEFO शेल्फ क्रम की जांच करें।" },
      "rem-pre-close": { title: "बंद करने से पहले स्टॉक और एक्सपायरी समेटना", desc: "क्षतिग्रस्त/एक्सपायर आइटम और दैनिक साइकिल-काउंट दर्ज करें।" },
      "rem-closing-cash": { title: "क्लोजिंग चेकलिस्ट और कैश हैंडओवर मिलान", desc: "नकद गिनें, UPI मिलान जांचें, मालिक को हैंडओवर दें और दुकान सुरक्षित करें।" },
      "rem-escalation": { title: "दैनिक अधूरे कार्य एस्केलेशन", desc: "अधूरी चेकलिस्ट, कैश अंतर और अनसुलझी ग्राहक शिकायतों की समीक्षा करें।" },
      "rem-weekly-cycle": { title: "साप्ताहिक साइकिल काउंट और खरीद योजना", desc: "जरूरी उत्पादों के कम-स्टॉक सुझाव, सप्लायर ऑर्डर और ट्रेन भाड़ा जांचें।" },
      "rem-weekly-expiry": { title: "साप्ताहिक एक्सपायरी समीक्षा और ग्राहक-सेवा प्रशिक्षण", desc: "30/14/7/2-दिन नजदीकी एक्सपायरी बैच जांचें और 15 मिनट स्टाफ प्रशिक्षण करें।" },
      "rem-monthly-review": { title: "मासिक व्यवसाय प्रदर्शन और KPI समीक्षा", desc: "मासिक बिक्री, ग्रॉस मार्जिन, किराया/वेतन/परिवहन खर्च और सप्लायर बकाया देखें।" }
    }
  };

  function openStaffOpsModal() {
    let modal = document.getElementById("shalomStaffOpsModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "shalomStaffOpsModal";
      modal.style.cssText = "position:fixed;inset:0;z-index:99998;background:rgba(2,18,11,0.85);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;";
      document.body.appendChild(modal);
    }
    renderStaffOpsModal();
    modal.style.display = "flex";
  }

  function closeStaffOpsModal() {
    const modal = document.getElementById("shalomStaffOpsModal");
    if (modal) modal.style.display = "none";
  }

  function getCurrentStaffName() {
    try {
      const raw = localStorage.getItem("shalom_active_staff");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.name) return parsed.name;
      }
    } catch (e) {}
    return "Counter Staff";
  }

  function renderStaffOpsModal() {
    const modal = document.getElementById("shalomStaffOpsModal");
    if (!modal) return;
    const lang = getOpsLang();
    const isHi = lang === "hi";
    const today = todayISO();
    const day = getDayChecklists(today);
    const stats = getChecklistStats(today);
    const roster = getTodayRoster();
    const due = getDueReminders();
    const staffName = getCurrentStaffName();

    const dayLabel = isHi ? (HI_TEXT.days[roster.dayName] || roster.dayName) : roster.dayName;
    const hoursLabel = isHi ? HI_TEXT.hoursWeekdays : STORE_HOURS.weekdays;

    const renderGroup = (key, title) => {
      const items = CHECKLIST_TEMPLATES[key];
      return `
        <div style="margin-bottom:14px;background:rgba(0,0,0,0.28);border:1px solid rgba(212,175,55,0.22);border-radius:10px;padding:12px;">
          <div style="font-weight:700;color:#f4df91;font-size:0.86rem;margin-bottom:8px;">${title} (${stats.sectionStats[key].done}/${stats.sectionStats[key].total})</div>
          ${items.map(item => {
            const st = day.items[item.id] || {};
            const labelText = isHi ? (HI_TEXT.checklist[item.id] || item.text) : item.text;
            return `
              <label style="display:flex;align-items:flex-start;gap:8px;padding:5px 0;font-size:0.82rem;color:${st.done ? "#86efac" : "#e2e8f0"};cursor:pointer;">
                <input type="checkbox" ${st.done ? "checked" : ""} onchange="ShalomOps.toggleFromPOS('${item.id}', this.checked)" style="margin-top:3px;accent-color:#10b981;">
                <span>${esc(labelText)}${st.done && st.by ? ` <small style="color:#94a3b8;">(✓ ${esc(st.by)})</small>` : ""}</span>
              </label>`;
          }).join("")}
        </div>`;
    };

    modal.innerHTML = `
      <div style="background:#072219;border:1.5px solid #d4af37;border-radius:14px;max-width:760px;width:100%;max-height:90vh;overflow-y:auto;padding:20px;color:#fff;box-shadow:0 20px 50px rgba(0,0,0,0.6);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid rgba(212,175,55,0.25);padding-bottom:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;color:#f4df91;font-size:1.1rem;">${isHi ? HI_TEXT.modalTitle : "📋 Daily Store Tasks &amp; Shift Reminders"} (${esc(today)})</h3>
            <div style="font-size:0.78rem;color:#9bb2a7;margin-top:3px;">
              ${esc(hoursLabel)} • ${isHi ? HI_TEXT.rosterLabel : "Roster"} (${esc(dayLabel)}): ${isHi ? HI_TEXT.openLabel : "Open"}: <b>${esc(roster.opening)}</b> | ${isHi ? HI_TEXT.stockLabel : "Stock"}: <b>${esc(roster.stockCheck)}</b> | ${isHi ? HI_TEXT.closeLabel : "Close"}: <b>${esc(roster.closing)}</b>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;shrink:0;">
            <button onclick="ShalomOps.setOpsLang('en')" style="background:${!isHi ? "#d4af37" : "rgba(255,255,255,0.08)"};color:${!isHi ? "#02120b" : "#fff"};border:1px solid rgba(212,175,55,0.4);border-radius:6px;padding:4px 8px;cursor:pointer;font-size:0.75rem;font-weight:700;">EN</button>
            <button onclick="ShalomOps.setOpsLang('hi')" style="background:${isHi ? "#d4af37" : "rgba(255,255,255,0.08)"};color:${isHi ? "#02120b" : "#fff"};border:1px solid rgba(212,175,55,0.4);border-radius:6px;padding:4px 8px;cursor:pointer;font-size:0.75rem;font-weight:700;">हिंदी</button>
            <button onclick="ShalomOps.closeStaffOpsModal()" style="background:none;border:1px solid rgba(255,255,255,0.2);color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer;font-size:1.1rem;">&times;</button>
          </div>
        </div>

        ${due.length ? `
          <div style="background:rgba(245,158,11,0.16);border:1px solid #f59e0b;border-radius:10px;padding:10px 12px;margin-bottom:14px;">
            <div style="font-weight:700;color:#fcd34d;font-size:0.84rem;margin-bottom:6px;">${isHi ? HI_TEXT.dueTitle : "⏰ Due Reminders Now"} (${due.length})</div>
            ${due.map(r => {
              const rTitle = isHi && HI_TEXT.reminders[r.id] ? HI_TEXT.reminders[r.id].title : r.title;
              return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:0.8rem;border-top:1px dashed rgba(245,158,11,0.25);">
                <span><b>${esc(r.time)}</b> — ${esc(rTitle)} <span style="color:#cbd5e1;">(${esc(r.owner)})</span></span>
                <span style="display:flex;gap:6px;">
                  <button onclick="ShalomOps.markReminderDonePOS('${r.id}')" style="background:#10b981;color:#02120b;border:none;border-radius:6px;padding:3px 8px;font-weight:700;cursor:pointer;font-size:0.75rem;">${isHi ? HI_TEXT.doneBtn : "✓ Done"}</button>
                  <button onclick="ShalomOps.snoozeReminderPOS('${r.id}')" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:3px 8px;cursor:pointer;font-size:0.75rem;">${isHi ? HI_TEXT.snoozeBtn : "15m"}</button>
                </span>
              </div>`;
            }).join("")}
          </div>` : ""}

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:0.82rem;">
          <span>${isHi ? HI_TEXT.staffLabel : "Staff"}: <strong style="color:#34d399;">${esc(staffName)}</strong></span>
          <span>${isHi ? HI_TEXT.progressLabel : "Today's Progress"}: <strong style="color:#f4df91;">${stats.completed}/${stats.total} (${stats.pct}%)</strong></span>
        </div>

        ${renderGroup("opening", isHi ? HI_TEXT.secOpening : "🌅 Opening Checklist (Before 10:00 AM)")}
        ${renderGroup("during", isHi ? HI_TEXT.secDuring : "🛒 During-Shift Checklist (10:00 AM – 8:30 PM)")}
        ${renderGroup("closing", isHi ? HI_TEXT.secClosing : "🌙 Closing & Cash Handover Checklist (8:30 PM)")}

        <div style="background:rgba(0,0,0,0.28);border:1px solid rgba(212,175,55,0.22);border-radius:10px;padding:12px;">
          <div style="font-weight:700;color:#f4df91;font-size:0.84rem;margin-bottom:6px;">${isHi ? HI_TEXT.handoverTitle : "💵 Quick Shift Cash Handover Log"}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:8px;">
            <input id="posHndFloat" type="number" placeholder="${isHi ? HI_TEXT.phFloat : "Opening Float ₹"}" style="padding:7px;border-radius:6px;border:1px solid #334155;background:#02120b;color:#fff;font-size:0.8rem;">
            <input id="posHndExpected" type="number" placeholder="${isHi ? HI_TEXT.phExpected : "Expected Cash ₹"}" style="padding:7px;border-radius:6px;border:1px solid #334155;background:#02120b;color:#fff;font-size:0.8rem;">
            <input id="posHndCounted" type="number" placeholder="${isHi ? HI_TEXT.phCounted : "Counted Cash ₹"}" style="padding:7px;border-radius:6px;border:1px solid #334155;background:#02120b;color:#fff;font-size:0.8rem;">
            <input id="posHndUpi" type="number" placeholder="${isHi ? HI_TEXT.phUpi : "UPI Total ₹"}" style="padding:7px;border-radius:6px;border:1px solid #334155;background:#02120b;color:#fff;font-size:0.8rem;">
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="posHndNotes" type="text" placeholder="${isHi ? HI_TEXT.phNotes : "Notes / incomplete task reason..."}" value="${esc(day.escalationNote || "")}" style="flex:1;min-width:180px;padding:7px;border-radius:6px;border:1px solid #334155;background:#02120b;color:#fff;font-size:0.8rem;">
            <button onclick="ShalomOps.submitHandoverFromPOS()" style="background:#d4af37;color:#02120b;border:none;border-radius:6px;padding:7px 14px;font-weight:800;cursor:pointer;font-size:0.8rem;">${isHi ? HI_TEXT.saveBtn : "Save Handover &amp; Submit"}</button>
          </div>
        </div>
      </div>`;
  }

  global.ShalomOps = {
    STORE_HOURS,
    HI_TEXT,
    getOpsLang,
    setOpsLang,
    CHECKLIST_TEMPLATES,
    getRoster,
    saveRoster,
    getTodayRoster,
    getDayChecklists,
    toggleChecklistItem,
    saveChecklistEscalation,
    getChecklistStats,
    getReminders,
    saveReminders,
    getDueReminders,
    markReminderStatus,
    snoozeReminder,
    addCustomReminder,
    toggleReminderEnabled,
    deleteCustomReminder,
    getExpiryBatches,
    addExpiryBatch,
    updateExpiryStatus,
    classifyExpiry,
    getEssentialThresholds,
    addEssentialThreshold,
    removeEssentialThreshold,
    evaluateEssentialsAgainstLiveStock,
    getCashHandovers,
    recordCashHandover,
    acknowledgeCashHandover,
    getPlans,
    updatePlanStep,
    buildWhatsAppReminderURL,
    requestDesktopNotificationPermission,
    notifyDesktop,
    startReminderWatcher,
    openStaffOpsModal,
    closeStaffOpsModal,
    renderStaffOpsModal,
    toggleFromPOS(itemId, checked) {
      toggleChecklistItem(itemId, getCurrentStaffName(), checked);
      renderStaffOpsModal();
    },
    markReminderDonePOS(remId) {
      markReminderStatus(remId, "done");
      renderStaffOpsModal();
    },
    snoozeReminderPOS(remId) {
      snoozeReminder(remId, 15);
      renderStaffOpsModal();
    },
    submitHandoverFromPOS() {
      const staff = getCurrentStaffName();
      const openingFloat = Number(document.getElementById("posHndFloat")?.value) || 0;
      const expectedCash = Number(document.getElementById("posHndExpected")?.value) || 0;
      const countedCash = Number(document.getElementById("posHndCounted")?.value) || 0;
      const upiTotal = Number(document.getElementById("posHndUpi")?.value) || 0;
      const notes = document.getElementById("posHndNotes")?.value || "";
      saveChecklistEscalation(notes, staff);
      if (expectedCash > 0 || countedCash > 0) {
        recordCashHandover({ staffName: staff, openingFloat, expectedCash, countedCash, upiTotal, notes });
      }
      alert("✅ Shift checklist & cash handover saved!");
      renderStaffOpsModal();
    }
  };
})(window);
