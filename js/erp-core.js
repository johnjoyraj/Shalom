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
    CASH_DIFFERENCES: "shalom_cash_differences_v1"
  };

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

  async function setLiveStock(productId, newQty) {
    const overrides = getStockOverrides();
    overrides[productId] = Math.max(0, Number(newQty) || 0);
    safeWriteJSON(KEYS.STOCK, overrides);
    // Sync individual stock override to Firebase /stock/{productId}
    try {
      await firebasePut("stock", productId, {
        productId,
        stock: overrides[productId],
        updatedAt: new Date().toISOString()
      });
    } catch (e) {}
    return overrides[productId];
  }

  function getStockMovements() {
    return safeReadJSON(KEYS.STOCK_MOVEMENTS, []);
  }

  async function recordStockMovement(entry) {
    const movements = getStockMovements();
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
      staffName: entry.staffName || "Admin"
    };
    movements.unshift(record);
    // Keep last 2000 movements in localStorage to avoid quota bloat; full history in Firebase
    safeWriteJSON(KEYS.STOCK_MOVEMENTS, movements.slice(0, 2000));
    await firebasePut("stock_movements", record.id, record);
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

  global.ShalomERPCore = {
    FIREBASE_BASE_URL,
    KEYS,
    safeReadJSON,
    safeWriteJSON,
    firebasePut,
    firebaseGetAll,
    mergeById,
    getStockOverrides,
    getLiveStock,
    setLiveStock,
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
    applySavedMrpOverrides,
    getProductCostMeta,
    calculateGSTBreakdown,
    getFinancialYearRange,
    getCurrentFYStartYear,
    parseRecordISODate,
    createFullBackupJSON,
    exportToCSV
  };
})(window);
