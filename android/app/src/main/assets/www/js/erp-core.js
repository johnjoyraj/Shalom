/**
 * Shalom Kerala Stores - Shared ERP Core, Accounting & Cloud Sync Engine
 * Preserves all existing LocalStorage keys & Firebase RTDB nodes.
 * Additive-only schema for Purchases, Payments, Stock Movements, Cost Overrides & GST.
 */

(function (global) {
  const FIREBASE_BASE_URL = "https://adonaibroadcast-11095.firebaseio.com";

  const KEYS = {
    // Existing preserved keys
    STOCK: "shalom_live_stock_v1",
    BILLS: "shalom_pos_bills_v1",
    EXPENSES: "shalom_expenses_v1",
    ORDERS: "shalom_store_orders_v1",
    PARTIES: "shalom_dashboard_parties_v1",
    STAFF: "shalom_staff_accounts_v1",
    ACTIVE_STAFF: "shalom_active_staff",
    // New additive ERP keys
    PURCHASES: "shalom_purchases_v1",
    PAYMENTS: "shalom_payments_v1",
    STOCK_MOVEMENTS: "shalom_stock_movements_v1",
    COST_OVERRIDES: "shalom_cost_overrides_v1",
    OPENING_BALANCES: "shalom_opening_balances_v1",
    CASH_TRANSFERS: "shalom_cash_transfers_v1",
    CASH_DIFFERENCES: "shalom_cash_differences_v1",
    ATTENDANCE: "shalom_staff_attendance_v1",
    CUSTOM_PRODUCTS: "shalom_custom_products_v1",
    PRODUCT_EDITS: "shalom_product_edits_v1",
    DELETED_PRODUCTS: "shalom_deleted_products_v1"
  };

  const CATALOG_RESET_EPOCH = "2026-12-17-prod-reset-v1";
  (function applyProductionResetEpochOnce() {
    try {
      if (localStorage.getItem("shalom_catalog_epoch_v1") === CATALOG_RESET_EPOCH) return;
      [
        KEYS.STOCK,
        KEYS.BILLS,
        KEYS.EXPENSES,
        KEYS.ORDERS,
        KEYS.PURCHASES,
        KEYS.PAYMENTS,
        KEYS.STOCK_MOVEMENTS,
        KEYS.COST_OVERRIDES,
        KEYS.OPENING_BALANCES,
        KEYS.CASH_TRANSFERS,
        KEYS.CASH_DIFFERENCES,
        KEYS.CUSTOM_PRODUCTS,
        KEYS.PRODUCT_EDITS,
        KEYS.DELETED_PRODUCTS,
        "shalom_mrp_overrides_v1"
      ].forEach(k => localStorage.removeItem(k));
      localStorage.setItem("shalom_catalog_epoch_v1", CATALOG_RESET_EPOCH);
    } catch (e) {}
  })();

  function safeReadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWriteJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      console.warn("[ERPCore] localStorage write error:", key, e);
      return false;
    }
  }

  function sanitizeFirebaseKey(id) {
    return String(id || "").replace(/[.#$\[\]\/]/g, "_").trim();
  }

  async function firebasePut(node, id, payload) {
    const cleanId = sanitizeFirebaseKey(id);
    if (!cleanId) return false;
    const data = JSON.parse(JSON.stringify(payload));
    if (node === "stock") {
      const db = typeof ShalomCloudSync !== "undefined" && ShalomCloudSync.isReady && ShalomCloudSync.isReady()
        ? ShalomCloudSync.db
        : (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length ? firebase.database() : null);
      if (!db) return false;
      await db.ref(`${node}/${cleanId}`).set(data);
      return true;
    }
    let ok = false;
    try {
      const resp = await fetch(`${FIREBASE_BASE_URL}/${node}/${cleanId}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      ok = resp.ok;
    } catch (e) {
      console.warn(`[ERPCore] REST PUT ${node}/${cleanId} failed:`, e);
    }
    if (typeof ShalomCloudSync !== "undefined" && ShalomCloudSync.isReady && ShalomCloudSync.isReady()) {
      try {
        await ShalomCloudSync.db.ref(`${node}/${cleanId}`).set(data);
        ok = true;
      } catch (e) {}
    }
    return ok;
  }

  async function firebaseGetAll(node) {
    try {
      const resp = await fetch(`${FIREBASE_BASE_URL}/${node}.json`, { cache: "no-store" });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data || typeof data !== "object") return [];
      return Object.values(data).filter(Boolean);
    } catch (e) {
      return null;
    }
  }

  function mergeById(localArr, cloudArr, idField = "id", sortField = "timestamp") {
    const map = new Map();
    (localArr || []).forEach(item => {
      if (item && item[idField]) map.set(String(item[idField]), item);
    });
    (cloudArr || []).forEach(item => {
      if (item && item[idField]) map.set(String(item[idField]), item);
    });
    return Array.from(map.values()).sort((a, b) => {
      const tA = new Date(a[sortField] || a.date || 0).getTime();
      const tB = new Date(b[sortField] || b.date || 0).getTime();
      return tB - tA;
    });
  }

  // =========================================================================
  // STOCK MOVEMENTS & ADJUSTMENTS
  // =========================================================================
  function getStockOverrides() {
    return safeReadJSON(KEYS.STOCK, {});
  }

  function getLiveStock(product) {
    const overrides = getStockOverrides();
    if (overrides[product.id] !== undefined) {
      return Math.max(0, Number(overrides[product.id]) || 0);
    }
    return Math.max(0, Number(product.stock) || 0);
  }

  async function setLiveStock(productId, newQty, options = {}) {
    const overrides = getStockOverrides();
    overrides[productId] = Math.max(0, Number(newQty) || 0);
    safeWriteJSON(KEYS.STOCK, overrides);
    if (options.syncCloud !== false) {
      try {
        await firebasePut("stock", productId, {
          productId,
          stock: overrides[productId],
          updatedAt: new Date().toISOString()
        });
      } catch (e) {}
    }
    return overrides[productId];
  }

  function getStockMovements() {
    return safeReadJSON(KEYS.STOCK_MOVEMENTS, []);
  }

  async function recordStockMovement(entry, options = {}) {
    const record = {
      id: entry.id || `MOV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: entry.timestamp || new Date().toISOString(),
      date: entry.date || new Date().toISOString().slice(0, 10),
      type: entry.type || "ADJUSTMENT", // SALE, ONLINE_ORDER, PURCHASE, ADJUSTMENT, OPENING
      productId: entry.productId,
      productCode: entry.productCode || "",
      productName: entry.productName || "",
      qtyDelta: Number(entry.qtyDelta) || 0,
      prevStock: Number(entry.prevStock) || 0,
      newStock: Number(entry.newStock) || 0,
      unitCost: entry.unitCost !== undefined && entry.unitCost !== null ? Number(entry.unitCost) : null,
      refNo: entry.refNo || "",
      reason: entry.reason || "",
      staffId: entry.staffId || (getActiveStaff()?.id || ""),
      staffName: entry.staffName || (getActiveStaff()?.name || "Admin")
    };
    const movements = getStockMovements().filter(item => item && item.id !== record.id);
    movements.unshift(record);
    // Keep last 2000 movements in localStorage to avoid quota bloat; full history in Firebase
    safeWriteJSON(KEYS.STOCK_MOVEMENTS, movements.slice(0, 2000));
    if (options.syncCloud !== false) await firebasePut("stock_movements", record.id, record);
    return record;
  }

  async function syncStockMovementsFromCloud() {
    const cloud = await firebaseGetAll("stock_movements");
    if (!cloud) return getStockMovements();
    const merged = mergeById(getStockMovements(), cloud, "id", "timestamp");
    safeWriteJSON(KEYS.STOCK_MOVEMENTS, merged.slice(0, 2000));
    return merged;
  }

  // =========================================================================
  // PURCHASES & SUPPLIER INVOICES (Admin-Only)
  // =========================================================================
  function getPurchases() {
    return safeReadJSON(KEYS.PURCHASES, []);
  }

  async function savePurchaseInvoice(purchase) {
    const list = getPurchases();
    const clean = {
      ...purchase,
      id: purchase.id || `PUR-${Date.now()}`,
      billNo: purchase.billNo || `PO-${Date.now().toString().slice(-6)}`,
      timestamp: purchase.timestamp || new Date().toISOString(),
      date: purchase.date || new Date().toISOString().slice(0, 10)
    };
    const filtered = list.filter(p => p.id !== clean.id);
    filtered.unshift(clean);
    safeWriteJSON(KEYS.PURCHASES, filtered);
    await firebasePut("purchases", clean.id, clean);
    return clean;
  }

  async function syncPurchasesFromCloud() {
    const cloud = await firebaseGetAll("purchases");
    if (!cloud) return getPurchases();
    const merged = mergeById(getPurchases(), cloud, "id", "timestamp");
    safeWriteJSON(KEYS.PURCHASES, merged);
    return merged;
  }

  // =========================================================================
  // PAYMENTS & COLLECTIONS (Customer Receipts & Supplier Payouts)
  // =========================================================================
  function getPayments() {
    return safeReadJSON(KEYS.PAYMENTS, []);
  }

  async function savePaymentRecord(payment) {
    const list = getPayments();
    const clean = {
      ...payment,
      id: payment.id || `PAY-${Date.now()}`,
      timestamp: payment.timestamp || new Date().toISOString(),
      date: payment.date || new Date().toISOString().slice(0, 10)
    };
    const filtered = list.filter(p => p.id !== clean.id);
    filtered.unshift(clean);
    safeWriteJSON(KEYS.PAYMENTS, filtered);
    await firebasePut("payments", clean.id, clean);
    return clean;
  }

  async function syncPaymentsFromCloud() {
    const cloud = await firebaseGetAll("payments");
    if (!cloud) return getPayments();
    const merged = mergeById(getPayments(), cloud, "id", "timestamp");
    safeWriteJSON(KEYS.PAYMENTS, merged);
    return merged;
  }

  // =========================================================================
  // CASH BANK DEPOSITS & CASH DRAWER DIFFERENCE LOG
  // =========================================================================
  function getCashTransfers() {
    return safeReadJSON(KEYS.CASH_TRANSFERS, []);
  }

  async function saveCashTransfer(transfer) {
    const list = getCashTransfers();
    const clean = {
      ...transfer,
      id: transfer.id || `BNK-${Date.now()}`,
      timestamp: transfer.timestamp || new Date().toISOString(),
      date: transfer.date || new Date().toISOString().slice(0, 10),
      type: transfer.type || "BANK_DEPOSIT",
      amount: Math.max(0, Number(transfer.amount) || 0)
    };
    const filtered = list.filter(x => x.id !== clean.id);
    filtered.unshift(clean);
    safeWriteJSON(KEYS.CASH_TRANSFERS, filtered);
    await firebasePut("cash_transfers", clean.id, clean);
    return clean;
  }

  async function syncCashTransfersFromCloud() {
    const cloud = await firebaseGetAll("cash_transfers");
    if (!cloud) return getCashTransfers();
    const merged = mergeById(getCashTransfers(), cloud, "id", "timestamp");
    safeWriteJSON(KEYS.CASH_TRANSFERS, merged);
    return merged;
  }

  function getCashDifferences() {
    return safeReadJSON(KEYS.CASH_DIFFERENCES, []);
  }

  async function saveCashDifference(diff) {
    const list = getCashDifferences();
    const clean = {
      ...diff,
      id: diff.id || `DIFF-${Date.now()}`,
      timestamp: diff.timestamp || new Date().toISOString(),
      date: diff.date || new Date().toISOString().slice(0, 10),
      direction: diff.direction === "ADD" ? "ADD" : "DEDUCT",
      amount: Math.max(0, Number(diff.amount) || 0)
    };
    const filtered = list.filter(x => x.id !== clean.id);
    filtered.unshift(clean);
    safeWriteJSON(KEYS.CASH_DIFFERENCES, filtered);
    await firebasePut("cash_differences", clean.id, clean);
    return clean;
  }

  async function syncCashDifferencesFromCloud() {
    const cloud = await firebaseGetAll("cash_differences");
    if (!cloud) return getCashDifferences();
    const merged = mergeById(getCashDifferences(), cloud, "id", "timestamp");
    safeWriteJSON(KEYS.CASH_DIFFERENCES, merged);
    return merged;
  }

  // =========================================================================
  // ADMIN COST & GST HELPERS
  // =========================================================================
  function getCostOverrides() {
    return safeReadJSON(KEYS.COST_OVERRIDES, {});
  }

  async function setProductCostOverride(productId, purchasePrice, hsnCode = null, gstRate = null, mrpRate = null) {
    const overrides = getCostOverrides();
    const prev = overrides[productId] || {};
    const validMrp = mrpRate !== null && mrpRate !== undefined && mrpRate !== "" && Number(mrpRate) > 0
      ? Math.round(Number(mrpRate) * 100) / 100
      : null;

    overrides[productId] = {
      ...prev,
      productId,
      purchasePrice: purchasePrice !== null && purchasePrice !== "" ? Number(purchasePrice) : (prev.purchasePrice ?? null),
      hsnCode: hsnCode !== null ? String(hsnCode).trim() : (prev.hsnCode || ""),
      gstRate: gstRate !== null && gstRate !== "" ? Number(gstRate) : (prev.gstRate ?? null),
      updatedAt: new Date().toISOString()
    };
    // Strictly ignore 0/null/blank MRP so existing Master MRP is never overwritten
    if (validMrp !== null) {
      overrides[productId].mrpRate = validMrp;
      if (typeof SHALOM_PRODUCTS !== "undefined" && Array.isArray(SHALOM_PRODUCTS)) {
        const prod = SHALOM_PRODUCTS.find(p => p.id === productId);
        if (prod) prod.mrp = validMrp;
      }
    }

    safeWriteJSON(KEYS.COST_OVERRIDES, overrides);
    await firebasePut("cost_overrides", productId, overrides[productId]);
    return overrides[productId];
  }

  async function setProductMrpOverride(productId, mrpRate, options = {}) {
    const num = Number(mrpRate);
    if (isNaN(num) || num < 0) return null;
    const rounded = Math.round(num * 100) / 100;
    const overrides = getCostOverrides();
    const prev = overrides[productId] || {};
    overrides[productId] = {
      ...prev,
      productId,
      mrpRate: rounded,
      updatedAt: new Date().toISOString()
    };
    if (typeof SHALOM_PRODUCTS !== "undefined" && Array.isArray(SHALOM_PRODUCTS)) {
      const prod = SHALOM_PRODUCTS.find(p => p.id === productId);
      if (prod) prod.mrp = rounded;
    }
    safeWriteJSON(KEYS.COST_OVERRIDES, overrides);
    if (options.syncCloud !== false) await firebasePut("cost_overrides", productId, overrides[productId]);
    return overrides[productId];
  }

  function applySavedMrpOverrides() {
    if (typeof SHALOM_PRODUCTS === "undefined" || !Array.isArray(SHALOM_PRODUCTS)) return;
    const overrides = getCostOverrides();
    SHALOM_PRODUCTS.forEach(p => {
      const ov = overrides[p.id];
      if (ov && Number(ov.mrpRate) > 0) {
        p.mrp = Number(ov.mrpRate);
      }
    });
  }
  applySavedMrpOverrides();

  function getProductCostMeta(product) {
    const overrides = getCostOverrides();
    const ov = overrides[product.id];
    const base = (typeof SHALOM_ADMIN_COST_MAP !== "undefined" && SHALOM_ADMIN_COST_MAP[product.id]) || {};

    const rawCost = (ov && ov.purchasePrice !== undefined && ov.purchasePrice !== null)
      ? ov.purchasePrice
      : (base.purchasePrice !== undefined ? base.purchasePrice : null);

    const isAvailable = rawCost !== null && !isNaN(Number(rawCost)) && Number(rawCost) > 0;
    return {
      purchasePrice: isAvailable ? Number(rawCost) : null,
      isAvailable,
      hsnCode: (ov && ov.hsnCode) || base.hsnCode || "",
      gstRate: (ov && ov.gstRate !== null && ov.gstRate !== undefined) ? Number(ov.gstRate) : Number(base.gstRate ?? product.gstRate ?? 0),
      lowStockAlert: Number(base.lowStockAlert ?? 5),
      salesTaxInclusive: base.salesTaxInclusive || "Exclusive",
      purchaseTaxInclusive: base.purchaseTaxInclusive || "Exclusive"
    };
  }

  function calculateGSTBreakdown(amount, gstRate = 0, isInclusive = true) {
    const amt = Number(amount) || 0;
    const rate = Number(gstRate) || 0;
    if (rate <= 0 || amt <= 0) {
      return { taxableValue: amt, cgst: 0, sgst: 0, totalTax: 0, grossTotal: amt };
    }
    let taxable = amt;
    let tax = 0;
    if (isInclusive) {
      taxable = amt / (1 + rate / 100);
      tax = amt - taxable;
    } else {
      tax = amt * (rate / 100);
    }
    const half = Math.round((tax / 2) * 100) / 100;
    return {
      taxableValue: Math.round(taxable * 100) / 100,
      cgst: half,
      sgst: half,
      totalTax: Math.round(tax * 100) / 100,
      grossTotal: isInclusive ? Math.round(amt * 100) / 100 : Math.round((amt + tax) * 100) / 100
    };
  }

  // Indian Financial Year helper (Apr 1 to Mar 31)
  function getFinancialYearRange(fyStartYear) {
    const y = Number(fyStartYear);
    return {
      label: `FY ${y}-${String(y + 1).slice(-2)}`,
      start: `${y}-04-01`,
      end: `${y + 1}-03-31`
    };
  }

  function getCurrentFYStartYear() {
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  }

  function parseRecordISODate(rec) {
    if (!rec) return "";
    if (rec.date && /^\d{4}-\d{2}-\d{2}$/.test(rec.date)) return rec.date;
    if (rec.timestamp) {
      const d = new Date(rec.timestamp);
      if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
    if (rec.date && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(rec.date)) {
      const [dd, mm, yyyy] = rec.date.split("/");
      return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    }
    return "";
  }

  // =========================================================================
  // BACKUP & EXPORT UTILITIES
  // =========================================================================
  function createFullBackupJSON() {
    const backup = {
      exportedAt: new Date().toISOString(),
      store: "Shalom Kerala Stores, Gorakhpur",
      localStorage: {}
    };
    Object.keys(KEYS).forEach(k => {
      const storageKey = KEYS[k];
      backup.localStorage[storageKey] = safeReadJSON(storageKey, null);
    });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shalom_erp_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportToCSV(filename, headers, rows) {
    const escapeCell = (val) => {
      const s = val === null || val === undefined ? "" : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [headers.map(escapeCell).join(",")];
    rows.forEach(r => lines.push(r.map(escapeCell).join(",")));
    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // =========================================================================
  // STAFF MANAGEMENT, PERSISTENT LOGIN & REVOCATION
  // =========================================================================
  const DEFAULT_STAFF = [
    { id: "staff-admin", name: "John Joy (Admin)", username: "admin", role: "Admin", pin: "7379", avatar: "👑", active: true },
    { id: "staff-anjana", name: "Anjana Emmanuel", username: "anjana", role: "Counter Staff", pin: "1111", avatar: "👩‍💼", active: true },
    { id: "staff-joy", name: "Joy", username: "joy", role: "Counter Staff", pin: "2222", avatar: "👨‍💼", active: true },
    { id: "staff-suresh", name: "Suresh Kumar", username: "suresh", role: "Counter Staff", pin: "3333", avatar: "👨‍💼", active: true },
    { id: "staff-ramesh", name: "Ramesh", username: "ramesh", role: "Counter Staff", pin: "4444", avatar: "👨‍💼", active: true }
  ];

  function getStaffAccounts() {
    const saved = safeReadJSON(KEYS.STAFF, null);
    if (!Array.isArray(saved) || !saved.length) {
      safeWriteJSON(KEYS.STAFF, DEFAULT_STAFF);
      return DEFAULT_STAFF.map(s => ({ ...s }));
    }
    // Ensure required seed staff exist if migrating from legacy roster
    const hasSeed = saved.some(s => s.id === "staff-anjana" || /anjana/i.test(s.name || ""));
    if (!hasSeed) {
      safeWriteJSON(KEYS.STAFF, DEFAULT_STAFF);
      return DEFAULT_STAFF.map(s => ({ ...s }));
    }
    // Ensure newly onboarded Ramesh exists unless explicitly removed
    const hasRamesh = saved.some(s => s.id === "staff-ramesh" || /ramesh/i.test(s.name || ""));
    if (!hasRamesh) {
      saved.push({ id: "staff-ramesh", name: "Ramesh", username: "ramesh", role: "Counter Staff", pin: "4444", avatar: "👨‍💼", active: true });
      safeWriteJSON(KEYS.STAFF, saved);
    }
    return saved;
  }

  async function saveStaffAccounts(accounts, syncCloud = true) {
    safeWriteJSON(KEYS.STAFF, accounts);
    if (syncCloud) {
      for (const s of accounts) {
        await firebasePut("staff_accounts", s.id, s);
      }
    }
    return accounts;
  }

  async function syncStaffFromCloud() {
    const cloud = await firebaseGetAll("staff_accounts");
    if (cloud && cloud.length > 0) {
      const merged = mergeById(getStaffAccounts(), cloud, "id", "updatedAt");
      safeWriteJSON(KEYS.STAFF, merged);
      return merged;
    }
    const local = getStaffAccounts();
    for (const s of local) {
      await firebasePut("staff_accounts", s.id, s);
    }
    return local;
  }

  async function addStaffMember({ name, username, role = "Counter Staff", pin, avatar = "👤" }) {
    const cleanName = String(name || "").trim();
    const cleanPin = String(pin || "").trim();
    if (!cleanName || !cleanPin) throw new Error("Staff name and PIN are required.");
    const cleanUser = String(username || cleanName.toLowerCase().replace(/[^a-z0-9]/g, "")).trim();
    const accounts = getStaffAccounts();
    const newStaff = {
      id: `staff-${Date.now()}`,
      name: cleanName,
      username: cleanUser,
      role: role || "Counter Staff",
      pin: cleanPin,
      avatar,
      active: true,
      removed: false,
      updatedAt: new Date().toISOString()
    };
    accounts.push(newStaff);
    safeWriteJSON(KEYS.STAFF, accounts);
    await firebasePut("staff_accounts", newStaff.id, newStaff);
    return newStaff;
  }

  async function setStaffActiveStatus(staffId, isActive) {
    const accounts = getStaffAccounts();
    const target = accounts.find(s => s.id === staffId);
    if (!target) return null;
    target.active = !!isActive;
    if (isActive) target.removed = false;
    target.updatedAt = new Date().toISOString();
    safeWriteJSON(KEYS.STAFF, accounts);
    await firebasePut("staff_accounts", target.id, target);
    return target;
  }

  async function removeStaffMember(staffId) {
    const accounts = getStaffAccounts();
    const target = accounts.find(s => s.id === staffId);
    if (!target) return false;
    target.active = false;
    target.removed = true;
    target.removedAt = new Date().toISOString();
    target.updatedAt = new Date().toISOString();
    safeWriteJSON(KEYS.STAFF, accounts);
    await firebasePut("staff_accounts", target.id, target);
    const active = getActiveStaff();
    if (active && active.id === staffId) {
      logoutStaff();
    }
    return true;
  }

  function getActiveStaff() {
    try {
      const raw = localStorage.getItem(KEYS.ACTIVE_STAFF) || sessionStorage.getItem(KEYS.ACTIVE_STAFF);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  async function loginStaff(staffIdOrUsername, pin) {
    const roster = await syncStaffFromCloud().catch(() => getStaffAccounts());
    const q = String(staffIdOrUsername || "").trim().toLowerCase();
    const staff = roster.find(s =>
      String(s.id || "").toLowerCase() === q
      || String(s.username || "").toLowerCase() === q
      || String(s.name || "").toLowerCase() === q
    );
    if (!staff) return { ok: false, error: "Staff account not found." };
    if (staff.active === false || staff.removed === true) {
      return { ok: false, error: "This account has been deactivated or removed by Admin." };
    }
    if (String(staff.pin) !== String(pin || "").trim()) {
      return { ok: false, error: "Incorrect PIN. Please try again." };
    }
    const sessionObj = {
      id: staff.id,
      name: staff.name,
      username: staff.username || "",
      role: staff.role || "Counter Staff",
      avatar: staff.avatar || "👤",
      active: true,
      loggedInAt: new Date().toISOString()
    };
    safeWriteJSON(KEYS.ACTIVE_STAFF, sessionObj);
    return { ok: true, staff: sessionObj };
  }

  function logoutStaff() {
    try {
      localStorage.removeItem(KEYS.ACTIVE_STAFF);
      sessionStorage.removeItem(KEYS.ACTIVE_STAFF);
    } catch (e) {}
  }

  async function verifyActiveStaffSession() {
    const active = getActiveStaff();
    if (!active || !active.id) return { valid: false, reason: "no_session" };
    const roster = await syncStaffFromCloud().catch(() => getStaffAccounts());
    const found = roster.find(s => s.id === active.id || (active.id === "staff-1" && s.id === "staff-admin"));
    if (!found || found.active === false || found.removed === true) {
      logoutStaff();
      return { valid: false, reason: "revoked", staffName: active.name };
    }
    const refreshed = {
      ...active,
      name: found.name,
      username: found.username || active.username || "",
      role: found.role || active.role || "Counter Staff",
      avatar: found.avatar || active.avatar || "👤",
      active: true
    };
    safeWriteJSON(KEYS.ACTIVE_STAFF, refreshed);
    return { valid: true, staff: refreshed };
  }

  // =========================================================================
  // DAILY STAFF ATTENDANCE
  // =========================================================================
  function getLocalTodayDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getAttendanceRecords() {
    const list = safeReadJSON(KEYS.ATTENDANCE, []);
    return Array.isArray(list) ? list.sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))) : [];
  }

  async function syncAttendanceFromCloud() {
    const cloud = await firebaseGetAll("attendance");
    if (!cloud) return getAttendanceRecords();
    const merged = mergeById(getAttendanceRecords(), cloud, "id", "updatedAt");
    safeWriteJSON(KEYS.ATTENDANCE, merged);
    return merged.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  async function submitStaffAttendance(hours, dateStr = null) {
    const check = await verifyActiveStaffSession();
    if (!check.valid) {
      return { ok: false, reason: check.reason, error: check.reason === "revoked" ? "Your account was deactivated/removed by Admin." : "Please sign in first." };
    }
    const staff = check.staff;
    const h = Math.round((Number(hours) || 0) * 100) / 100;
    if (isNaN(h) || h <= 0 || h > 24) {
      return { ok: false, error: "Please enter valid worked hours (between 0.25 and 24)." };
    }
    const today = dateStr || getLocalTodayDate();
    const recId = `ATT_${sanitizeFirebaseKey(staff.id)}_${today}`;

    const all = await syncAttendanceFromCloud().catch(() => getAttendanceRecords());
    const existing = all.find(r => r.id === recId || (r.staffId === staff.id && r.date === today));
    if (existing) {
      return { ok: false, reason: "duplicate", existing, error: `Attendance already submitted for ${today} (${existing.hours} hrs).` };
    }

    const record = {
      id: recId,
      date: today,
      staffId: staff.id,
      staffName: staff.name,
      hours: h,
      submittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastEditedBy: staff.name
    };
    const next = [record, ...all];
    safeWriteJSON(KEYS.ATTENDANCE, next);
    await firebasePut("attendance", recId, record);
    return { ok: true, record };
  }

  async function adminSaveAttendance({ id = null, date, staffId, staffName, hours, editorName = "Admin" }) {
    const h = Math.round((Number(hours) || 0) * 100) / 100;
    if (!date || !staffId || isNaN(h) || h <= 0 || h > 24) {
      throw new Error("Valid Date, Staff, and Worked Hours (0.25 - 24) are required.");
    }
    const recId = id || `ATT_${sanitizeFirebaseKey(staffId)}_${date}`;
    const all = getAttendanceRecords();
    const idx = all.findIndex(r => r.id === recId || (r.staffId === staffId && r.date === date));
    const existing = idx >= 0 ? all[idx] : null;
    const record = {
      id: recId,
      date,
      staffId,
      staffName: staffName || (existing ? existing.staffName : staffId),
      hours: h,
      submittedAt: existing ? existing.submittedAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastEditedBy: editorName || "Admin"
    };
    if (idx >= 0) all[idx] = record;
    else all.unshift(record);
    safeWriteJSON(KEYS.ATTENDANCE, all);
    await firebasePut("attendance", recId, record);
    return record;
  }

  // =========================================================================
  // SINGLE SOURCE OF TRUTH: CATALOG, CUSTOM PRODUCTS, EDITS & STOCK COUNTS
  // =========================================================================
  function getCustomProducts() {
    return safeReadJSON(KEYS.CUSTOM_PRODUCTS, []);
  }

  function getProductEdits() {
    return safeReadJSON(KEYS.PRODUCT_EDITS, {});
  }

  function getDeletedProductIds() {
    const arr = safeReadJSON(KEYS.DELETED_PRODUCTS, []);
    return new Set(Array.isArray(arr) ? arr : []);
  }

  async function saveCustomProduct(prod) {
    const list = getCustomProducts();
    const id = prod.id || `custom-${Date.now()}`;
    const record = {
      id,
      code: String(prod.code || id).trim(),
      barcode: String(prod.barcode || prod.code || id).trim(),
      name: String(prod.name || "").trim(),
      category: prod.category || "kerala-food",
      categoryName: prod.categoryName || "Kerala Food",
      subCategory: prod.subCategory || "General",
      unit: prod.unit || "Pack",
      price: Number(prod.price) || 0,
      mrp: Number(prod.mrp) || Number(prod.price) || 0,
      wholesaleCost: Number(prod.wholesaleCost) || 0,
      gstRate: Number(prod.gstRate) || 0,
      hsnCode: String(prod.hsnCode || "").trim(),
      stock: Math.max(0, Number(prod.stock) || 0),
      inStock: (Number(prod.stock) || 0) > 0,
      image: prod.image || "images/hero.jpg",
      createdAt: new Date().toISOString()
    };
    const filtered = list.filter(p => p.id !== id);
    filtered.unshift(record);
    safeWriteJSON(KEYS.CUSTOM_PRODUCTS, filtered);
    if (record.wholesaleCost > 0 || record.hsnCode || record.gstRate >= 0) {
      await setProductCostOverride(id, {
        wholesaleCost: record.wholesaleCost,
        gstRate: record.gstRate,
        hsnCode: record.hsnCode
      });
    }
    await setLiveStock(id, record.stock);
    await firebasePut("custom_products", id, record);
    return record;
  }

  async function saveProductEdit(productId, patch) {
    const edits = getProductEdits();
    const prev = edits[productId] || {};
    const merged = {
      ...prev,
      ...(patch.name !== undefined ? { name: String(patch.name).trim() } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.categoryName !== undefined ? { categoryName: patch.categoryName } : {}),
      ...(patch.unit !== undefined ? { unit: String(patch.unit).trim() } : {}),
      ...(patch.price !== undefined ? { price: Number(patch.price) || 0 } : {}),
      ...(patch.mrp !== undefined ? { mrp: Number(patch.mrp) || 0 } : {}),
      ...(patch.gstRate !== undefined ? { gstRate: Number(patch.gstRate) || 0 } : {}),
      ...(patch.hsnCode !== undefined ? { hsnCode: String(patch.hsnCode).trim() } : {}),
      updatedAt: new Date().toISOString()
    };
    edits[productId] = merged;
    safeWriteJSON(KEYS.PRODUCT_EDITS, edits);
    if (patch.gstRate !== undefined || patch.hsnCode !== undefined) {
      await setProductCostOverride(productId, {
        ...(patch.gstRate !== undefined ? { gstRate: Number(patch.gstRate) || 0 } : {}),
        ...(patch.hsnCode !== undefined ? { hsnCode: String(patch.hsnCode).trim() } : {})
      });
    }
    if (patch.mrp !== undefined) {
      await setProductMrpOverride(productId, Number(patch.mrp) || 0);
    }
    await firebasePut("product_edits", productId, merged);
    return merged;
  }

  function getActiveCatalog(baseList) {
    const base = Array.isArray(baseList)
      ? baseList
      : (typeof SHALOM_PRODUCTS !== "undefined" && Array.isArray(SHALOM_PRODUCTS) ? SHALOM_PRODUCTS : []);
    const custom = getCustomProducts();
    const edits = getProductEdits();
    const deleted = getDeletedProductIds();
    const overrides = getStockOverrides();
    const mrpSaved = safeReadJSON("shalom_mrp_overrides_v1", {});

    const byId = new Map();
    [...custom, ...base].forEach(p => {
      if (!p || !p.id || deleted.has(p.id) || byId.has(p.id)) return;
      const e = edits[p.id] || {};
      const liveQty = overrides[p.id] !== undefined ? Math.max(0, Number(overrides[p.id]) || 0) : Math.max(0, Number(p.stock) || 0);
      const mrpVal = e.mrp !== undefined ? Number(e.mrp) : (mrpSaved[p.id] !== undefined ? Number(mrpSaved[p.id]) : Number(p.mrp || p.price || 0));
      byId.set(p.id, {
        ...p,
        ...e,
        mrp: mrpVal,
        stock: liveQty,
        inStock: liveQty > 0
      });
    });
    return Array.from(byId.values());
  }

  function getInventorySummary(baseList) {
    const items = getActiveCatalog(baseList);
    let inStock = 0, lowStock = 0, outStock = 0, totalUnits = 0, totalSellingValue = 0;
    items.forEach(p => {
      const qty = Math.max(0, Number(p.stock) || 0);
      totalUnits += qty;
      totalSellingValue += qty * (Number(p.price) || 0);
      if (qty <= 0) outStock++;
      else if (qty <= 2) lowStock++;
      else inStock++;
    });
    return {
      totalSkus: items.length,
      inStock,
      lowStock,
      outStock,
      lowOrOut: lowStock + outStock,
      totalUnits,
      totalSellingValue
    };
  }

  global.ShalomERPCore = {
    FIREBASE_BASE_URL,
    KEYS,
    safeReadJSON,
    safeWriteJSON,
    sanitizeFirebaseKey,
    firebasePut,
    firebaseGetAll,
    mergeById,
    getStockOverrides,
    getLiveStock,
    setLiveStock,
    getCustomProducts,
    getProductEdits,
    saveCustomProduct,
    saveProductEdit,
    getActiveCatalog,
    getInventorySummary,
    getStockMovements,
    recordStockMovement,
    syncStockMovementsFromCloud,
    getPurchases,
    savePurchaseInvoice,
    syncPurchasesFromCloud,
    getPayments,
    savePaymentRecord,
    syncPaymentsFromCloud,
    getCashTransfers,
    saveCashTransfer,
    syncCashTransfersFromCloud,
    getCashDifferences,
    saveCashDifference,
    syncCashDifferencesFromCloud,
    getCostOverrides,
    setProductCostOverride,
    setProductMrpOverride,
    applySavedMrpOverrides,
    getProductCostMeta,
    DEFAULT_STAFF,
    getStaffAccounts,
    saveStaffAccounts,
    syncStaffFromCloud,
    addStaffMember,
    setStaffActiveStatus,
    removeStaffMember,
    getActiveStaff,
    loginStaff,
    logoutStaff,
    verifyActiveStaffSession,
    getLocalTodayDate,
    getAttendanceRecords,
    syncAttendanceFromCloud,
    submitStaffAttendance,
    adminSaveAttendance,
    calculateGSTBreakdown,
    getFinancialYearRange,
    getCurrentFYStartYear,
    parseRecordISODate,
    createFullBackupJSON,
    exportToCSV
  };
})(window);
