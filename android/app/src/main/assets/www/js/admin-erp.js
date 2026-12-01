/**
 * Shalom Kerala Stores — Admin-Only ERP, Purchase, Inventory Valuation & Accounting Engine
 * Strictly loaded ONLY on Admin-authenticated pages (dashboard.html).
 * Never loaded on index.html or billing.html.
 */

(function (global) {
  const state = {
    activeTab: "overview",
    purchaseCart: [],
    fyStartYear: ShalomERPCore ? ShalomERPCore.getCurrentFYStartYear() : new Date().getFullYear(),
    dateFrom: "",
    dateTo: "",
    valSearch: "",
    valCategory: "ALL",
    valFilter: "ALL",
    ledgerType: "ALL",
    ledgerSearch: "",
    ledgerShowZero: false
  };

  function fmt(n) {
    const num = Number(n) || 0;
    return "₹" + num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function getBills() {
    if (typeof appState !== "undefined" && Array.isArray(appState.bills) && appState.bills.length) {
      return appState.bills;
    }
    return ShalomERPCore.safeReadJSON(ShalomERPCore.KEYS.BILLS, []);
  }

  function getExpenses() {
    if (typeof appState !== "undefined" && Array.isArray(appState.expenses) && appState.expenses.length) {
      return appState.expenses;
    }
    return ShalomERPCore.safeReadJSON(ShalomERPCore.KEYS.EXPENSES, []);
  }

  function getPurchases() {
    return ShalomERPCore.getPurchases();
  }

  function getPayments() {
    return ShalomERPCore.getPayments();
  }

  function getAllParties() {
    const saved = ShalomERPCore.safeReadJSON(ShalomERPCore.KEYS.PARTIES, []);
    const baseline = typeof BASELINE_PARTIES !== "undefined" ? BASELINE_PARTIES : [];
    const directory = typeof SHALOM_PARTIES_DIRECTORY !== "undefined" ? SHALOM_PARTIES_DIRECTORY : [];

    const map = new Map();
    const keyOf = (p) => `${(p.type || "Customer").toLowerCase()}:${(p.mobile || p.name || "").toLowerCase().trim()}`;

    directory.forEach(p => map.set(keyOf(p), { ...p }));
    baseline.forEach(p => map.set(keyOf(p), { ...p }));
    saved.forEach(p => map.set(keyOf(p), { ...p }));
    return Array.from(map.values());
  }

  function saveAllParties(parties) {
    ShalomERPCore.safeWriteJSON(ShalomERPCore.KEYS.PARTIES, parties);
    if (typeof appState !== "undefined") {
      appState.parties = parties.filter(p => (Number(p.pendingAmount) || 0) > 0);
    }
  }

  function getProducts() {
    return typeof SHALOM_PRODUCTS !== "undefined" && Array.isArray(SHALOM_PRODUCTS) ? SHALOM_PRODUCTS : [];
  }

  function filterByDateRange(records, fromDate, toDate) {
    if (!fromDate && !toDate) return records;
    return records.filter(r => {
      const d = ShalomERPCore.parseRecordISODate(r);
      if (!d) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }

  // =========================================================================
  // TAB NAVIGATION
  // =========================================================================
  function switchAdminTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".erp-subnav-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll(".erp-module-panel").forEach(p => {
      p.style.display = p.id === `erpPanel_${tabId}` ? "block" : "none";
    });
    const overviewIds = ["kpiPendingBillsCard", "dashboardOverviewContent"];
    const ovEl = document.getElementById("dashboardOverviewContent");
    if (ovEl) ovEl.style.display = tabId === "overview" ? "block" : "none";

    if (tabId === "purchases") renderPurchasesModule();
    else if (tabId === "salesReports") renderSalesReportsModule();
    else if (tabId === "pnl") renderPnLModule();
    else if (tabId === "valuation") renderValuationModule();
    else if (tabId === "ledgers") renderLedgersModule();
    else if (tabId === "gst") renderGSTModule();
    else if (tabId === "backup") renderBackupModule();
  }

  // =========================================================================
  // 1 & 2. PURCHASE MANAGEMENT & PURCHASE INVOICE CREATION
  // =========================================================================
  function renderPurchasesModule() {
    const el = document.getElementById("erpPanel_purchases");
    if (!el) return;
    const suppliers = getAllParties().filter(p => p.type === "Supplier");
    const products = getProducts();
    const purchases = getPurchases();

    const supplierOpts = suppliers.map(s => `<option value="${esc(s.id)}">${esc(s.name)} ${s.mobile ? "(" + esc(s.mobile) + ")" : ""}</option>`).join("");
    const prodOpts = products.slice(0, 1500).map(p => `<option value="${esc(p.id)}">${esc(p.name)} [${esc(p.code || p.id)}]</option>`).join("");

    const cartRows = state.purchaseCart.map((item, idx) => {
      const gst = ShalomERPCore.calculateGSTBreakdown(item.unitCost * item.qty, item.gstRate, item.taxInclusive);
      return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${esc(item.name)}</strong><br><small style="color:#94a3b8;">HSN: ${esc(item.hsnCode || "N/A")} | GST: ${item.gstRate}%</small></td>
          <td><input type="number" min="1" value="${item.qty}" onchange="ShalomAdminERP.updatePurchaseCartItem(${idx}, 'qty', this.value)" style="width:70px; padding:4px; background:#031810; color:#fff; border:1px solid #3d6052; border-radius:6px;"></td>
          <td><input type="number" step="0.01" min="0" value="${item.unitCost}" onchange="ShalomAdminERP.updatePurchaseCartItem(${idx}, 'unitCost', this.value)" style="width:90px; padding:4px; background:#031810; color:#fff; border:1px solid #3d6052; border-radius:6px;"></td>
          <td>${fmt(gst.taxableValue)}</td>
          <td>${fmt(gst.totalTax)}</td>
          <td><strong>${fmt(gst.grossTotal)}</strong></td>
          <td><button type="button" class="hero-btn" style="padding:4px 8px; color:#f87171;" onclick="ShalomAdminERP.removePurchaseCartItem(${idx})">✕</button></td>
        </tr>`;
    }).join("");

    let totTaxable = 0, totTax = 0, totGrand = 0;
    state.purchaseCart.forEach(item => {
      const gst = ShalomERPCore.calculateGSTBreakdown(item.unitCost * item.qty, item.gstRate, item.taxInclusive);
      totTaxable += gst.taxableValue;
      totTax += gst.totalTax;
      totGrand += gst.grossTotal;
    });

    const purRows = purchases.slice(0, 50).map(p => `
      <tr>
        <td style="font-family:var(--font-mono); color:var(--gold-light);">${esc(p.billNo)}</td>
        <td>${esc(p.date)}</td>
        <td><strong>${esc(p.supplierName)}</strong></td>
        <td>${(p.items || []).length} items</td>
        <td>${fmt(p.taxableTotal)}</td>
        <td>${fmt(p.gstTotal)}</td>
        <td><strong>${fmt(p.grandTotal)}</strong></td>
        <td><span class="kpi-badge ${p.paymentStatus === 'Paid' ? 'badge-receivable' : 'badge-payable'}">${esc(p.paymentStatus)}</span></td>
        <td><button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.printPurchaseVoucher('${esc(p.id)}')">🖨️ Print</button></td>
      </tr>`).join("");

    el.innerHTML = `
      <div class="erp-grid-2">
        <div class="erp-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <h3 class="erp-card-title" style="margin:0;">🧾 Create Purchase Invoice (Stock Inward)</h3>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <input type="file" id="purXlsFileInput" accept=".xls,.xlsx,.csv" style="display:none;" onchange="ShalomAdminERP.importPurchaseFromXLS(event)">
              <input type="file" id="purPdfFileInput" accept=".pdf" style="display:none;" onchange="ShalomAdminERP.importPurchaseFromPDF(event)">
              <button type="button" class="hero-btn primary" style="padding:6px 12px; font-size:0.78rem;" onclick="const inp=document.getElementById('purXlsFileInput'); if(inp){inp.value=''; inp.click();}">📥 Import XLS</button>
              <button type="button" class="hero-btn primary" style="padding:6px 12px; font-size:0.78rem; background:linear-gradient(135deg,#0284c7,#0369a1); color:#fff; border-color:#38bdf8;" onclick="document.getElementById('purPdfFileInput').click()">📄 Upload PDF Bill</button>
              <button type="button" class="hero-btn" style="padding:6px 10px; font-size:0.78rem;" onclick="ShalomAdminERP.downloadPurchaseXLSTemplate()">⬇️ XLS Template</button>
            </div>
          </div>
          <div class="erp-form-grid">
            <div>
              <label class="erp-label">Supplier / Vendor</label>
              <select id="purSupplierSelect" class="erp-input">
                <option value="">-- Select Supplier --</option>
                ${supplierOpts}
              </select>
            </div>
            <div>
              <label class="erp-label">Or New Supplier Name</label>
              <input type="text" id="purNewSupplierName" class="erp-input" placeholder="Optional if not in list">
            </div>
            <div>
              <label class="erp-label">Supplier Invoice / Bill No.</label>
              <input type="text" id="purBillNo" class="erp-input" value="PUR-${Date.now().toString().slice(-6)}">
            </div>
            <div>
              <label class="erp-label">Invoice Date</label>
              <input type="date" id="purDate" class="erp-input" value="${new Date().toISOString().slice(0, 10)}">
            </div>
          </div>

          <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
            <div style="flex:2; min-width:220px;">
              <label class="erp-label">Add Product to Purchase Bill</label>
              <select id="purProductSelect" class="erp-input">${prodOpts}</select>
            </div>
            <div style="width:90px;">
              <label class="erp-label">Qty</label>
              <input type="number" id="purAddQty" class="erp-input" value="1" min="1">
            </div>
            <div style="width:110px;">
              <label class="erp-label">Unit Cost (₹)</label>
              <input type="number" id="purAddCost" class="erp-input" step="0.01" placeholder="Auto">
            </div>
            <button type="button" class="hero-btn primary" onclick="ShalomAdminERP.addPurchaseItem()">+ Add Item</button>
          </div>

          <div style="overflow-x:auto; margin-top:14px;">
            <table class="erp-table">
              <thead><tr><th>#</th><th>Item</th><th>Qty</th><th>Unit Cost</th><th>Taxable</th><th>GST</th><th>Total</th><th></th></tr></thead>
              <tbody>${cartRows || '<tr><td colspan="8" style="text-align:center; color:#94a3b8; padding:18px;">Add items above to create a purchase invoice.</td></tr>'}</tbody>
            </table>
          </div>

          <div class="erp-form-grid" style="margin-top:14px;">
            <div>
              <label class="erp-label">Payment Status</label>
              <select id="purPayStatus" class="erp-input">
                <option value="Paid">Paid (Cash/Bank/UPI)</option>
                <option value="Credit">Credit (Add to Supplier Payable)</option>
                <option value="Partial">Partial Payment</option>
              </select>
            </div>
            <div>
              <label class="erp-label">Payment Mode</label>
              <select id="purPayMode" class="erp-input">
                <option value="Bank">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
              </select>
            </div>
            <div>
              <label class="erp-label">Amount Paid Now (₹)</label>
              <input type="number" step="0.01" id="purPaidNow" class="erp-input" value="${totGrand.toFixed(2)}">
            </div>
            <div style="display:flex; flex-direction:column; justify-content:flex-end;">
              <div style="font-size:0.82rem; color:#94a3b8;">Taxable: ${fmt(totTaxable)} | ITC GST: ${fmt(totTax)}</div>
              <div style="font-size:1.2rem; font-weight:800; color:var(--gold-light);">Grand Total: ${fmt(totGrand)}</div>
            </div>
          </div>

          <button type="button" class="hero-btn primary" style="width:100%; justify-content:center; margin-top:14px;" onclick="ShalomAdminERP.submitPurchaseInvoice()">
            💾 Save Purchase Invoice, Update Stock &amp; Sync Cloud
          </button>
        </div>

        <div class="erp-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h3 class="erp-card-title" style="margin:0;">📦 Purchase Register (${purchases.length})</h3>
            <button class="hero-btn" onclick="ShalomAdminERP.exportPurchasesCSV()">⬇️ Export CSV</button>
          </div>
          <div style="overflow-x:auto; max-height:540px;">
            <table class="erp-table">
              <thead><tr><th>Bill No</th><th>Date</th><th>Supplier</th><th>Items</th><th>Taxable</th><th>ITC</th><th>Total</th><th>Status</th><th></th></tr></thead>
              <tbody>${purRows || '<tr><td colspan="9" style="text-align:center; color:#94a3b8; padding:24px;">No purchase invoices recorded yet.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  function addPurchaseItem() {
    const pid = document.getElementById("purProductSelect").value;
    const qty = Math.max(1, Number(document.getElementById("purAddQty").value) || 1);
    const manualCost = document.getElementById("purAddCost").value;
    const prod = getProducts().find(p => p.id === pid);
    if (!prod) return;
    const meta = ShalomERPCore.getProductCostMeta(prod);
    const unitCost = manualCost !== "" ? Number(manualCost) : (meta.purchasePrice || 0);
    state.purchaseCart.push({
      productId: prod.id,
      code: prod.code || "",
      name: prod.name,
      qty,
      unitCost,
      gstRate: meta.gstRate || 0,
      hsnCode: meta.hsnCode || "",
      taxInclusive: meta.purchaseTaxInclusive === "Inclusive"
    });
    renderPurchasesModule();
  }

  function updatePurchaseCartItem(idx, field, val) {
    if (!state.purchaseCart[idx]) return;
    state.purchaseCart[idx][field] = Math.max(0, Number(val) || 0);
    renderPurchasesModule();
  }

  function removePurchaseCartItem(idx) {
    state.purchaseCart.splice(idx, 1);
    renderPurchasesModule();
  }

  async function submitPurchaseInvoice() {
    if (!state.purchaseCart.length) {
      alert("Please add at least one item to the purchase invoice.");
      return;
    }
    const selId = document.getElementById("purSupplierSelect").value;
    const newSupName = document.getElementById("purNewSupplierName").value.trim();
    const billNo = document.getElementById("purBillNo").value.trim() || `PUR-${Date.now().toString().slice(-6)}`;
    const date = document.getElementById("purDate").value || new Date().toISOString().slice(0, 10);
    const payStatus = document.getElementById("purPayStatus").value;
    const payMode = document.getElementById("purPayMode").value;
    const paidNow = Number(document.getElementById("purPaidNow").value) || 0;

    const parties = getAllParties();
    let supplier = parties.find(p => p.id === selId);
    if (!supplier && newSupName) {
      supplier = {
        id: `sup-${Date.now()}`,
        name: newSupName,
        mobile: "",
        type: "Supplier",
        location: "Gorakhpur",
        openingBalance: 0,
        pendingAmount: 0,
        source: "ERP"
      };
      parties.unshift(supplier);
    }
    if (!supplier) {
      alert("Please select an existing supplier or enter a new supplier name.");
      return;
    }

    let taxableTotal = 0, gstTotal = 0, grandTotal = 0;
    const items = state.purchaseCart.map(it => {
      const g = ShalomERPCore.calculateGSTBreakdown(it.unitCost * it.qty, it.gstRate, it.taxInclusive);
      taxableTotal += g.taxableValue;
      gstTotal += g.totalTax;
      grandTotal += g.grossTotal;
      return { ...it, taxableValue: g.taxableValue, cgst: g.cgst, sgst: g.sgst, totalAmount: g.grossTotal };
    });

    const dueAdded = payStatus === "Paid" ? 0 : Math.max(0, grandTotal - (payStatus === "Credit" ? 0 : paidNow));
    const purchaseRecord = {
      id: `PUR-${Date.now()}`,
      billNo,
      date,
      timestamp: new Date().toISOString(),
      supplierId: supplier.id,
      supplierName: supplier.name,
      items,
      taxableTotal: Math.round(taxableTotal * 100) / 100,
      gstTotal: Math.round(gstTotal * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100,
      paymentStatus: payStatus,
      paymentMode: payMode,
      amountPaid: payStatus === "Paid" ? grandTotal : (payStatus === "Credit" ? 0 : paidNow),
      balanceDue: Math.round(dueAdded * 100) / 100
    };

    await ShalomERPCore.savePurchaseInvoice(purchaseRecord);

    // Update stock, cost overrides & log stock movement
    const products = getProducts();
    for (const it of items) {
      const prod = products.find(p => p.id === it.productId);
      const prevStock = prod ? ShalomERPCore.getLiveStock(prod) : 0;
      const newStock = prevStock + it.qty;
      await ShalomERPCore.setLiveStock(it.productId, newStock);
      if (it.unitCost > 0) {
        await ShalomERPCore.setProductCostOverride(it.productId, it.unitCost, it.hsnCode, it.gstRate);
      }
      await ShalomERPCore.recordStockMovement({
        type: "PURCHASE",
        productId: it.productId,
        productCode: it.code,
        productName: it.name,
        qtyDelta: it.qty,
        prevStock,
        newStock,
        unitCost: it.unitCost,
        refNo: billNo,
        reason: `Purchase from ${supplier.name}`,
        staffName: "Admin"
      });
    }

    // Update supplier payable balance if credit/partial
    if (dueAdded > 0) {
      supplier.pendingAmount = Math.round(((Number(supplier.pendingAmount) || 0) + dueAdded) * 100) / 100;
      supplier.lastTransactionDate = date;
      saveAllParties(parties);
      await ShalomERPCore.firebasePut("parties", supplier.id, supplier);
    }

    state.purchaseCart = [];
    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderPurchasesModule();
    alert(`✅ Purchase Invoice ${billNo} saved! Stock & Supplier Ledger updated.`);
  }

  function downloadPurchaseXLSTemplate() {
    ShalomERPCore.exportToCSV(
      "shalom_purchase_import_template.csv",
      ["Item Code", "Item Name", "Qty", "Unit Cost", "GST %", "HSN Code", "Supplier", "Bill No", "Date"],
      [
        ["514182562487", "120W TYPE C CABLE", "10", "30", "0", "", "Subin Enterprises Delhi", "PUR-1001", new Date().toISOString().slice(0, 10)]
      ]
    );
  }

  function importPurchaseFromXLS(event) {
    const file = event && event.target && event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        let matrix = [];
        if (typeof XLSX !== "undefined") {
          const wb = XLSX.read(e.target.result, { type: "array" });
          const ws = wb.Sheets[wb.SheetNames[0]];
          matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
        } else {
          // Fallback CSV parser if offline
          const text = new TextDecoder().decode(e.target.result);
          matrix = text.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(",").map(c => c.replace(/^"|"$/g, "").trim()));
        }

        // Filter completely empty rows
        matrix = matrix.filter(r => Array.isArray(r) && r.some(c => String(c).trim() !== ""));
        if (matrix.length < 2) return alert("No data rows found in the uploaded XLS/CSV file.");

        // Auto-detect the real header row in the first 20 rows
        let headerRowIdx = 0;
        for (let i = 0; i < Math.min(20, matrix.length); i++) {
          const joined = matrix[i].map(c => String(c).toLowerCase()).join(" | ");
          const hasItemCol = /(item|product|particular|description|material|goods|name)/.test(joined);
          const hasNumCol = /(qty|quantity|rate|cost|price|amount|total)/.test(joined);
          if (hasItemCol && hasNumCol) {
            headerRowIdx = i;
            break;
          }
        }

        const headers = matrix[headerRowIdx].map(h => String(h || "").trim());
        let detectedSupplier = "", detectedBill = "", detectedDate = "";

        // Scan metadata rows above header for Supplier / Bill No / Date (cell by cell)
        for (let i = 0; i < headerRowIdx; i++) {
          matrix[i].forEach(rawCell => {
            const cell = String(rawCell || "").trim();
            if (!cell) return;
            if (!detectedSupplier) {
              const m = cell.match(/(?:Supplier|Vendor|Party|From|M\/s\.?)\s*[:\-]\s*(.+)/i);
              if (m) detectedSupplier = m[1].trim();
            }
            if (!detectedBill) {
              const m = cell.match(/(?:Bill|Invoice|Inv|PO)\s*(?:No\.?|Number|#)?\s*[:\-]\s*([A-Z0-9\-\/]{2,24})/i);
              if (m && /\d/.test(m[1])) detectedBill = m[1].trim();
            }
            if (!detectedDate) {
              const m = cell.match(/(\d{4}[\/\-]\d{2}[\/\-]\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/);
              if (m) detectedDate = m[1];
            }
          });
        }

        const rows = matrix.slice(headerRowIdx + 1).map(cols => {
          const obj = {};
          headers.forEach((h, i) => {
            if (h) obj[h] = cols[i] !== undefined ? cols[i] : "";
          });
          return obj;
        });

        const products = getProducts();
        const byCode = new Map();
        const byName = new Map();
        const normText = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        products.forEach(p => {
          if (p.code) byCode.set(String(p.code).trim().toLowerCase(), p);
          if (p.name) {
            byName.set(String(p.name).trim().toUpperCase(), p);
            byName.set(normText(p.name), p);
          }
        });

        const getField = (row, candidates) => {
          for (const k of Object.keys(row)) {
            const norm = k.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (candidates.some(c => norm.includes(c))) return row[k];
          }
          return "";
        };

        const normalizeDate = (val) => {
          if (typeof val === "number" && val > 20000 && val < 80000) {
            // Excel serial date
            const d = new Date(Math.round((val - 25569) * 86400 * 1000));
            if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
          }
          const s = String(val || "").trim();
          if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
          const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
          if (m) {
            const yr = m[3].length === 2 ? "20" + m[3] : m[3];
            return `${yr}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
          }
          return "";
        };

        let matched = 0, customAdded = 0;
        rows.forEach((r, idx) => {
          const code = String(getField(r, ["itemcode", "barcode", "code", "sku"])).trim();
          const name = String(getField(r, ["itemname", "productname", "particular", "description", "material", "name"])).trim();
          if (!name && !code) return;
          if (/^(total|sub\s*total|grand\s*total|cgst|sgst|igst|tax|discount)/i.test(name)) return;

          const qtyRaw = getField(r, ["qty", "quantity", "pcs", "nos", "units"]);
          const qty = Math.max(1, Number(String(qtyRaw).replace(/[^\d.]/g, "")) || 1);
          const costRaw = getField(r, ["unitcost", "purchaseprice", "unitprice", "cost", "rate", "price"]);
          const amtRaw = getField(r, ["total", "amount", "value"]);
          let unitCost = Number(String(costRaw).replace(/[^\d.]/g, ""));
          if ((!unitCost || isNaN(unitCost)) && amtRaw !== "") {
            const totAmt = Number(String(amtRaw).replace(/[^\d.]/g, "")) || 0;
            if (totAmt > 0) unitCost = Math.round((totAmt / qty) * 100) / 100;
          }
          const gstRaw = getField(r, ["gstrate", "gst", "tax"]);
          const hsnRaw = String(getField(r, ["hsn", "sac"])).trim();

          if (!detectedSupplier) detectedSupplier = String(getField(r, ["supplier", "vendor", "party"])).trim();
          if (!detectedBill) detectedBill = String(getField(r, ["billno", "invoiceno", "pono", "invoice"])).trim();
          if (!detectedDate) detectedDate = normalizeDate(getField(r, ["date"]));

          const prod = (code && byCode.get(code.toLowerCase()))
            || (name && (byName.get(name.toUpperCase()) || byName.get(normText(name))));

          if (prod) {
            const meta = ShalomERPCore.getProductCostMeta(prod);
            state.purchaseCart.push({
              productId: prod.id,
              code: prod.code || "",
              name: prod.name,
              qty,
              unitCost: !isNaN(unitCost) && unitCost > 0 ? unitCost : (meta.purchasePrice || 0),
              gstRate: gstRaw !== "" ? (Number(String(gstRaw).replace(/[^\d.]/g, "")) || 0) : (meta.gstRate || 0),
              hsnCode: hsnRaw || meta.hsnCode || "",
              taxInclusive: meta.purchaseTaxInclusive === "Inclusive"
            });
            matched++;
          } else {
            state.purchaseCart.push({
              productId: `XLS-${Date.now()}-${idx}`,
              code: code || "",
              name: name || code,
              qty,
              unitCost: !isNaN(unitCost) && unitCost > 0 ? unitCost : 0,
              gstRate: gstRaw !== "" ? (Number(String(gstRaw).replace(/[^\d.]/g, "")) || 0) : 0,
              hsnCode: hsnRaw || "",
              taxInclusive: false
            });
            customAdded++;
          }
        });

        renderPurchasesModule();
        if (detectedSupplier) {
          const supEl = document.getElementById("purNewSupplierName");
          if (supEl) supEl.value = detectedSupplier;
        }
        if (detectedBill) {
          const billEl = document.getElementById("purBillNo");
          if (billEl) billEl.value = detectedBill;
        }
        if (detectedDate) {
          const normD = normalizeDate(detectedDate);
          const dateEl = document.getElementById("purDate");
          if (dateEl && normD) dateEl.value = normD;
        }

        alert(`📥 XLS Import Complete:\n• ${matched} catalog item(s) matched\n• ${customAdded} new/unlisted item(s) added\n• Total ${matched + customAdded} item(s) loaded into Purchase Invoice.`);
      } catch (err) {
        alert("Failed to parse XLS/CSV file: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  async function importPurchaseFromPDF(event) {
    const file = event && event.target && event.target.files && event.target.files[0];
    if (!file) return;
    if (typeof pdfjsLib === "undefined") {
      alert("PDF parser library is still loading or offline. Please check internet connection and try again.");
      return;
    }

    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;

      const allLines = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        const byY = new Map();
        tc.items.forEach(item => {
          const y = Math.round(item.transform[5] / 4) * 4;
          if (!byY.has(y)) byY.set(y, []);
          byY.get(y).push({ x: item.transform[4], str: item.str });
        });
        Array.from(byY.keys()).sort((a, b) => b - a).forEach(y => {
          const lineText = byY.get(y).sort((a, b) => a.x - b.x).map(i => i.str).join(" ").replace(/\s+/g, " ").trim();
          if (lineText) allLines.push(lineText);
        });
      }

      const fullText = allLines.join("\n");
      const billMatch = fullText.match(/(?:Invoice|Bill|PO)\s*(?:No\.?|Number|#)?\s*[:\-]?\s*([A-Z0-9\-\/]{3,24})/i);
      const dateMatch = fullText.match(/(\d{4}[\/\-]\d{2}[\/\-]\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/);
      const supMatch = fullText.match(/(?:Supplier|Vendor|From|M\/s\.?)\s*[:\-]?\s*([A-Za-z0-9\s&.,]{3,45})/i);

      let detectedDate = "";
      if (dateMatch) {
        const dStr = dateMatch[1];
        if (/^\d{4}/.test(dStr)) detectedDate = dStr.replace(/\//g, "-");
        else {
          const parts = dStr.split(/[\/\-]/);
          if (parts.length === 3) {
            const yr = parts[2].length === 2 ? "20" + parts[2] : parts[2];
            detectedDate = `${yr}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
          }
        }
      }

      const products = getProducts();
      const byCode = new Map();
      products.forEach(p => { if (p.code) byCode.set(String(p.code).trim().toLowerCase(), p); });

      let matched = 0;
      allLines.forEach(line => {
        if (line.length < 4) return;
        const lower = line.toLowerCase();
        if (/total|subtotal|cgst|sgst|igst|invoice|bill no|gstin|phone|address/i.test(lower) && !/\d+\s+\d+/.test(line)) return;

        let prod = null;
        const tokens = line.split(/\s+/);
        for (const t of tokens) {
          if (t.length >= 4 && byCode.has(t.toLowerCase())) { prod = byCode.get(t.toLowerCase()); break; }
        }
        if (!prod) {
          const upper = line.toUpperCase();
          prod = products.find(p => p.name && p.name.length >= 5 && upper.includes(p.name.toUpperCase()));
        }

        if (prod) {
          const nums = (line.match(/\b\d+(?:\.\d{1,2})?\b/g) || []).map(Number).filter(n => !isNaN(n) && n > 0 && n < 1000000);
          const meta = ShalomERPCore.getProductCostMeta(prod);
          let qty = 1, unitCost = meta.purchasePrice || 0, gstRate = meta.gstRate || 0;
          if (nums.length >= 2) {
            const smallInt = nums.find(n => Number.isInteger(n) && n >= 1 && n <= 500);
            if (smallInt) qty = smallInt;
            const costCandidate = nums.find(n => n !== qty && n !== Number(prod.code));
            if (costCandidate) unitCost = costCandidate;
          }
          const gstHit = nums.find(n => [5, 12, 18, 28].includes(n) && line.includes("%"));
          if (gstHit) gstRate = gstHit;

          state.purchaseCart.push({
            productId: prod.id,
            code: prod.code || "",
            name: prod.name,
            qty,
            unitCost,
            gstRate,
            hsnCode: meta.hsnCode || "",
            taxInclusive: meta.purchaseTaxInclusive === "Inclusive"
          });
          matched++;
        }
      });

      renderPurchasesModule();
      if (supMatch && supMatch[1]) {
        const supEl = document.getElementById("purNewSupplierName");
        if (supEl) supEl.value = supMatch[1].trim();
      }
      if (billMatch && billMatch[1]) {
        const billEl = document.getElementById("purBillNo");
        if (billEl) billEl.value = billMatch[1].trim();
      }
      if (detectedDate && /^\d{4}-\d{2}-\d{2}$/.test(detectedDate)) {
        const dateEl = document.getElementById("purDate");
        if (dateEl) dateEl.value = detectedDate;
      }

      alert(`📄 PDF Purchase Bill Parsed (${pdf.numPages} page(s)):\n• ${matched} catalog item(s) matched & formatted into Purchase Entry\n• Bill No: ${billMatch ? billMatch[1] : "Auto"}\n• Supplier: ${supMatch ? supMatch[1].trim() : "Select manually"}\n\nPlease review quantities & unit costs before saving.`);
    } catch (err) {
      alert("Could not parse PDF purchase bill: " + err.message);
    } finally {
      event.target.value = "";
    }
  }

  function printPurchaseVoucher(purchaseId) {
    const p = getPurchases().find(x => x.id === purchaseId);
    if (!p) return;
    const w = window.open("", "_blank", "width=800,height=700");
    const rows = (p.items || []).map((it, i) => `
      <tr><td>${i + 1}</td><td>${esc(it.name)}</td><td>${esc(it.hsnCode || "-")}</td><td>${it.qty}</td><td>${fmt(it.unitCost)}</td><td>${it.gstRate}%</td><td>${fmt(it.totalAmount)}</td></tr>`).join("");
    w.document.write(`<html><head><title>Purchase Voucher ${esc(p.billNo)}</title><style>body{font-family:sans-serif;padding:24px;}table{width:100%;border-collapse:collapse;margin-top:14px;}th,td{border:1px solid #ccc;padding:8px;text-align:left;}</style></head>
      <body><h2>SHALOM KERALA STORES — PURCHASE VOUCHER</h2><p><strong>Voucher No:</strong> ${esc(p.billNo)} | <strong>Date:</strong> ${esc(p.date)}<br><strong>Supplier:</strong> ${esc(p.supplierName)} | <strong>Status:</strong> ${esc(p.paymentStatus)}</p>
      <table><thead><tr><th>#</th><th>Item</th><th>HSN</th><th>Qty</th><th>Unit Cost</th><th>GST%</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Taxable: ${fmt(p.taxableTotal)} | Input GST: ${fmt(p.gstTotal)} | Grand Total: ${fmt(p.grandTotal)}</h3></body></html>`);
    w.document.close();
    w.print();
  }

  // =========================================================================
  // 3 & 4. SALES SUMMARY & STAFF-WISE SALES REPORTS (Admin-Only)
  // =========================================================================
  function renderSalesReportsModule() {
    const el = document.getElementById("erpPanel_salesReports");
    if (!el) return;
    const allBills = getBills();
    const bills = filterByDateRange(allBills, state.dateFrom, state.dateTo);

    let totalRevenue = 0, totalDiscount = 0, totalUnits = 0;
    const byMode = {}, byStaff = {}, byProduct = {};

    bills.forEach(b => {
      const amt = Number(b.grandTotal) || 0;
      totalRevenue += amt;
      totalDiscount += Number(b.discount) || 0;
      totalUnits += Number(b.totalUnitsCount) || (b.items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0);

      const mode = b.paymentMode || "Other";
      byMode[mode] = (byMode[mode] || 0) + amt;

      const staff = b.staffName || b.createdByStaff || "Admin / Legacy";
      if (!byStaff[staff]) byStaff[staff] = { name: staff, bills: 0, units: 0, sales: 0, discount: 0, cash: 0, upi: 0 };
      byStaff[staff].bills += 1;
      byStaff[staff].sales += amt;
      byStaff[staff].discount += Number(b.discount) || 0;
      byStaff[staff].units += (b.items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
      if (mode.toLowerCase().includes("cash")) byStaff[staff].cash += amt;
      else byStaff[staff].upi += amt;

      (b.items || []).forEach(it => {
        const key = it.name || it.id || "Item";
        if (!byProduct[key]) byProduct[key] = { name: key, qty: 0, revenue: 0 };
        byProduct[key].qty += Number(it.quantity) || 1;
        byProduct[key].revenue += Number(it.subtotal) || ((Number(it.unitPrice) || 0) * (Number(it.quantity) || 1));
      });
    });

    const staffRows = Object.values(byStaff).sort((a, b) => b.sales - a.sales).map(s => `
      <tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td>${s.bills}</td>
        <td>${s.units}</td>
        <td>${fmt(s.cash)}</td>
        <td>${fmt(s.upi)}</td>
        <td>${fmt(s.discount)}</td>
        <td><strong style="color:var(--gold-light);">${fmt(s.sales)}</strong></td>
        <td>${fmt(s.bills ? s.sales / s.bills : 0)}</td>
      </tr>`).join("");

    const topProdRows = Object.values(byProduct).sort((a, b) => b.revenue - a.revenue).slice(0, 20).map((p, idx) => `
      <tr><td>${idx + 1}</td><td>${esc(p.name)}</td><td>${p.qty}</td><td><strong>${fmt(p.revenue)}</strong></td></tr>`).join("");

    const modeBadges = Object.entries(byMode).map(([m, v]) => `<div class="erp-stat-pill"><span>${esc(m)}</span><strong>${fmt(v)}</strong></div>`).join("");

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h3 class="erp-card-title" style="margin:0;">📊 Full Sales Summary &amp; Staff-Wise Performance</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <input type="date" id="repFromDate" class="erp-input" style="width:auto;" value="${state.dateFrom}" onchange="ShalomAdminERP.setDateFilter(this.value, document.getElementById('repToDate').value, 'salesReports')">
            <span style="color:#94a3b8;">to</span>
            <input type="date" id="repToDate" class="erp-input" style="width:auto;" value="${state.dateTo}" onchange="ShalomAdminERP.setDateFilter(document.getElementById('repFromDate').value, this.value, 'salesReports')">
            <button class="hero-btn" onclick="ShalomAdminERP.setDateFilter('', '', 'salesReports')">All Time</button>
            <button class="hero-btn primary" onclick="ShalomAdminERP.exportStaffSalesCSV()">⬇️ Export Staff CSV</button>
          </div>
        </div>
        <div class="erp-kpi-strip" style="margin-top:14px;">
          <div class="erp-stat-pill"><span>Total Invoices</span><strong>${bills.length}</strong></div>
          <div class="erp-stat-pill"><span>Units Sold</span><strong>${totalUnits}</strong></div>
          <div class="erp-stat-pill"><span>Total Discounts</span><strong>${fmt(totalDiscount)}</strong></div>
          <div class="erp-stat-pill"><span>Net Sales Revenue</span><strong style="color:#34d399;">${fmt(totalRevenue)}</strong></div>
          ${modeBadges}
        </div>
      </div>

      <div class="erp-grid-2">
        <div class="erp-card">
          <h3 class="erp-card-title">👥 Staff-Wise Sales Report</h3>
          <div style="overflow-x:auto;">
            <table class="erp-table">
              <thead><tr><th>Staff Name</th><th>Bills</th><th>Units</th><th>Cash</th><th>UPI/Bank</th><th>Discount</th><th>Total Sales</th><th>Avg Bill</th></tr></thead>
              <tbody>${staffRows || '<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:20px;">No sales in selected range.</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="erp-card">
          <h3 class="erp-card-title">🏆 Top 20 Selling Products</h3>
          <div style="overflow-x:auto; max-height:420px;">
            <table class="erp-table">
              <thead><tr><th>#</th><th>Product</th><th>Qty Sold</th><th>Revenue</th></tr></thead>
              <tbody>${topProdRows || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px;">No itemized sales in selected range.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  // =========================================================================
  // 5, 13 & 15. PROFIT & LOSS, BUSINESS PERFORMANCE & FINANCIAL YEAR REPORTS
  // =========================================================================
  function renderPnLModule() {
    const el = document.getElementById("erpPanel_pnl");
    if (!el) return;

    const fy = ShalomERPCore.getFinancialYearRange(state.fyStartYear);
    const from = state.dateFrom || fy.start;
    const to = state.dateTo || fy.end;

    const bills = filterByDateRange(getBills(), from, to);
    const expenses = filterByDateRange(getExpenses(), from, to);
    const purchases = filterByDateRange(getPurchases(), from, to);
    const products = getProducts();
    const prodMap = new Map(products.map(p => [p.id, p]));

    let grossSales = 0, discounts = 0, knownCOGS = 0, missingCostItems = 0, knownCostUnits = 0;
    bills.forEach(b => {
      grossSales += Number(b.subtotal || b.grandTotal || 0);
      discounts += Number(b.discount || 0);
      (b.items || []).forEach(it => {
        const prod = prodMap.get(it.id || it.productId);
        const qty = Number(it.quantity) || 1;
        if (prod) {
          const meta = ShalomERPCore.getProductCostMeta(prod);
          if (meta.isAvailable) {
            knownCOGS += meta.purchasePrice * qty;
            knownCostUnits += qty;
          } else {
            missingCostItems += qty;
          }
        } else {
          missingCostItems += qty;
        }
      });
    });

    const netRevenue = Math.max(0, grossSales - discounts);
    const grossProfit = netRevenue - knownCOGS;
    const grossMargin = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;

    let totalExpenses = 0;
    const expByCat = {};
    expenses.forEach(e => {
      const amt = Number(e.amount) || 0;
      totalExpenses += amt;
      const cat = e.category || "General";
      expByCat[cat] = (expByCat[cat] || 0) + amt;
    });

    const netProfit = grossProfit - totalExpenses;
    const netMargin = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;
    const totalPurchases = purchases.reduce((s, p) => s + (Number(p.grandTotal) || 0), 0);

    const curYear = ShalomERPCore.getCurrentFYStartYear();
    const fyOptions = [curYear, curYear - 1, curYear - 2].map(y => {
      const r = ShalomERPCore.getFinancialYearRange(y);
      return `<option value="${y}" ${y === state.fyStartYear ? "selected" : ""}>${r.label} (${r.start} to ${r.end})</option>`;
    }).join("");

    const expRows = Object.entries(expByCat).sort((a, b) => b[1] - a[1]).map(([c, v]) =>
      `<tr><td>${esc(c)}</td><td style="text-align:right;">${fmt(v)}</td></tr>`).join("");

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h3 class="erp-card-title" style="margin:0;">📈 Profit &amp; Loss Statement &amp; Financial Year Report</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setFY(this.value)">${fyOptions}</select>
            <button class="hero-btn" onclick="window.print()">🖨️ Print P&amp;L</button>
            <button class="hero-btn primary" onclick="ShalomAdminERP.exportPnLCSV('${from}','${to}')">⬇️ Export P&amp;L CSV</button>
          </div>
        </div>
        ${missingCostItems > 0 ? `<div style="margin-top:10px; padding:10px 14px; background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.45); border-radius:8px; color:#fcd34d; font-size:0.84rem;">
          ⚠️ <strong>${missingCostItems} sold unit(s)</strong> did not have a recorded purchase cost and were excluded from COGS (never estimated). Update missing costs in <strong>Inventory Valuation</strong> for 100% COGS accuracy.
        </div>` : ""}
      </div>

      <div class="erp-grid-2">
        <div class="erp-card">
          <h3 class="erp-card-title">📑 Trading &amp; P&amp;L Account (${esc(from)} to ${esc(to)})</h3>
          <table class="erp-table">
            <tbody>
              <tr><td>Gross Sales Revenue (${bills.length} bills)</td><td style="text-align:right;"><strong>${fmt(grossSales)}</strong></td></tr>
              <tr><td>Less: Sales Discounts</td><td style="text-align:right; color:#f87171;">- ${fmt(discounts)}</td></tr>
              <tr><td><strong>Net Sales Revenue</strong></td><td style="text-align:right;"><strong>${fmt(netRevenue)}</strong></td></tr>
              <tr><td>Less: Cost of Goods Sold (COGS — ${knownCostUnits} units)</td><td style="text-align:right; color:#f87171;">- ${fmt(knownCOGS)}</td></tr>
              <tr style="background:rgba(16,185,129,0.1);"><td><strong>Gross Profit (${grossMargin.toFixed(1)}%)</strong></td><td style="text-align:right; color:#34d399;"><strong>${fmt(grossProfit)}</strong></td></tr>
              <tr><td>Less: Operating Expenses (${expenses.length} entries)</td><td style="text-align:right; color:#f87171;">- ${fmt(totalExpenses)}</td></tr>
              <tr style="background:rgba(212,175,55,0.14);"><td><strong style="font-size:1.05rem;">Net Profit / (Loss) (${netMargin.toFixed(1)}%)</strong></td><td style="text-align:right; font-size:1.1rem; color:${netProfit >= 0 ? '#34d399' : '#f87171'};"><strong>${fmt(netProfit)}</strong></td></tr>
            </tbody>
          </table>
          <div style="margin-top:12px; font-size:0.82rem; color:#94a3b8;">Total Purchases Recorded in Period: <strong style="color:#fff;">${fmt(totalPurchases)}</strong> (${purchases.length} invoices)</div>
        </div>

        <div class="erp-card">
          <h3 class="erp-card-title">💸 Operating Expense Breakdown</h3>
          <table class="erp-table">
            <thead><tr><th>Expense Category</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>${expRows || '<tr><td colspan="2" style="text-align:center;color:#94a3b8;padding:20px;">No expenses recorded in this period.</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
  }

  // =========================================================================
  // 8 & 14. INVENTORY VALUATION + STOCK MOVEMENT & ADJUSTMENT (Admin-Only)
  // =========================================================================
  function renderValuationModule() {
    const el = document.getElementById("erpPanel_valuation");
    if (!el) return;
    const products = getProducts();
    const movements = ShalomERPCore.getStockMovements();

    let totalCostVal = 0, totalRetailVal = 0, totalUnits = 0, missingCostCount = 0;
    const byCat = {};
    const rows = [];

    products.forEach(p => {
      const qty = ShalomERPCore.getLiveStock(p);
      const meta = ShalomERPCore.getProductCostMeta(p);
      const retailPrice = Number(p.price) || 0;
      const retailVal = qty * retailPrice;
      const costVal = meta.isAvailable ? qty * meta.purchasePrice : 0;

      totalUnits += qty;
      totalRetailVal += retailVal;
      totalCostVal += costVal;
      if (!meta.isAvailable) missingCostCount++;

      const cat = p.categoryName || p.category || "Other";
      if (!byCat[cat]) byCat[cat] = { cat, items: 0, units: 0, costVal: 0, retailVal: 0 };
      byCat[cat].items++;
      byCat[cat].units += qty;
      byCat[cat].costVal += costVal;
      byCat[cat].retailVal += retailVal;

      const matchSearch = !state.valSearch || p.name.toLowerCase().includes(state.valSearch) || (p.code || "").toLowerCase().includes(state.valSearch);
      const matchCat = state.valCategory === "ALL" || cat === state.valCategory;
      const matchFilter = state.valFilter === "ALL" || (state.valFilter === "MISSING_COST" && !meta.isAvailable) || (state.valFilter === "LOW_STOCK" && qty <= meta.lowStockAlert);
      if (matchSearch && matchCat && matchFilter) {
        rows.push({ p, qty, meta, retailPrice, retailVal, costVal });
      }
    });

    const catOptions = Object.keys(byCat).sort().map(c => `<option value="${esc(c)}" ${state.valCategory === c ? "selected" : ""}>${esc(c)}</option>`).join("");
    const tableRows = rows.slice(0, 120).map(({ p, qty, meta, retailPrice, retailVal, costVal }) => `
      <tr>
        <td><strong>${esc(p.name)}</strong><br><small style="color:#94a3b8;">${esc(p.code || p.id)} | HSN: ${esc(meta.hsnCode || "N/A")}</small></td>
        <td>${qty}</td>
        <td>${meta.isAvailable ? fmt(meta.purchasePrice) : '<span class="kpi-badge badge-payable">Unavailable</span>'}</td>
        <td>${fmt(retailPrice)}</td>
        <td><strong>${meta.isAvailable ? fmt(costVal) : "—"}</strong></td>
        <td>${fmt(retailVal)}</td>
        <td><button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.promptStockCostAdjust('${esc(p.id)}')">✏️ Adjust</button></td>
      </tr>`).join("");

    const movRows = movements.slice(0, 30).map(m => `
      <tr>
        <td style="font-size:0.78rem;">${esc(m.date)}</td>
        <td><span class="kpi-badge ${m.qtyDelta >= 0 ? 'badge-receivable' : 'badge-payable'}">${esc(m.type)}</span></td>
        <td>${esc(m.productName)}</td>
        <td style="font-weight:700; color:${m.qtyDelta >= 0 ? '#34d399' : '#f87171'};">${m.qtyDelta >= 0 ? "+" : ""}${m.qtyDelta}</td>
        <td>${m.prevStock} → <strong>${m.newStock}</strong></td>
        <td style="font-size:0.78rem;">${esc(m.refNo || m.reason)}</td>
      </tr>`).join("");

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h3 class="erp-card-title" style="margin:0;">📦 Inventory Valuation (Cost vs Retail) &amp; Stock Movements</h3>
          <button class="hero-btn primary" onclick="ShalomAdminERP.exportValuationCSV()">⬇️ Export Valuation CSV</button>
        </div>
        <div class="erp-kpi-strip" style="margin-top:12px;">
          <div class="erp-stat-pill"><span>Total Units</span><strong>${totalUnits.toLocaleString("en-IN")}</strong></div>
          <div class="erp-stat-pill"><span>Purchase Cost Value</span><strong style="color:var(--gold-light);">${fmt(totalCostVal)}</strong></div>
          <div class="erp-stat-pill"><span>Retail Sale Value</span><strong style="color:#34d399;">${fmt(totalRetailVal)}</strong></div>
          <div class="erp-stat-pill"><span>Potential Gross Margin</span><strong>${fmt(totalRetailVal - totalCostVal)}</strong></div>
          <div class="erp-stat-pill"><span>Missing Purchase Cost</span><strong style="color:#fbbf24;">${missingCostCount} items</strong></div>
        </div>
      </div>

      <div class="erp-grid-2">
        <div class="erp-card">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
            <input type="text" id="valSearchInput" class="erp-input" style="flex:1; min-width:160px;" placeholder="Search item / barcode..." value="${esc(state.valSearch)}" oninput="ShalomAdminERP.setValFilter('valSearch', this.value.toLowerCase())">
            <button type="button" class="hero-btn primary" style="padding:7px 12px; font-size:0.8rem;" onclick="ShalomAdminERP.openAdminBarcodeScanner()">📷 Scan Barcode</button>
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setValFilter('valCategory', this.value)"><option value="ALL">All Categories</option>${catOptions}</select>
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setValFilter('valFilter', this.value)">
              <option value="ALL" ${state.valFilter === "ALL" ? "selected" : ""}>All Items</option>
              <option value="LOW_STOCK" ${state.valFilter === "LOW_STOCK" ? "selected" : ""}>Low / Out of Stock</option>
              <option value="MISSING_COST" ${state.valFilter === "MISSING_COST" ? "selected" : ""}>Missing Cost</option>
            </select>
          </div>
          <div style="overflow-x:auto; max-height:480px;">
            <table class="erp-table">
              <thead><tr><th>Product</th><th>Stock</th><th>Purchase Cost</th><th>Sale Price</th><th>Cost Value</th><th>Retail Value</th><th>Action</th></tr></thead>
              <tbody id="valTableBody">${tableRows}</tbody>
            </table>
          </div>
          <div id="valCountInfo" style="font-size:0.78rem; color:#94a3b8; margin-top:8px;">Showing top ${Math.min(120, rows.length)} of ${rows.length} matching items.</div>
        </div>

        <div class="erp-card">
          <h3 class="erp-card-title">🔄 Recent Stock Movement Audit Log (${movements.length})</h3>
          <div style="overflow-x:auto; max-height:480px;">
            <table class="erp-table">
              <thead><tr><th>Date</th><th>Type</th><th>Product</th><th>Delta</th><th>Stock</th><th>Ref / Reason</th></tr></thead>
              <tbody>${movRows || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">No stock movements logged yet. Sales, purchases, and adjustments will appear here.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  async function promptStockCostAdjust(productId) {
    const prod = getProducts().find(p => p.id === productId);
    if (!prod) return;
    const prevStock = ShalomERPCore.getLiveStock(prod);
    const meta = ShalomERPCore.getProductCostMeta(prod);

    const newStockStr = prompt(`Adjust Stock Qty for "${prod.name}" (Current: ${prevStock}):`, String(prevStock));
    if (newStockStr === null) return;
    const newStock = Math.max(0, Number(newStockStr));
    if (isNaN(newStock)) return alert("Invalid stock number.");

    const newCostStr = prompt(`Purchase Cost (₹) for "${prod.name}" (Current: ${meta.isAvailable ? meta.purchasePrice : "Unavailable"}):`, meta.isAvailable ? String(meta.purchasePrice) : "");
    if (newCostStr === null) return;

    const reason = prompt("Reason for adjustment (e.g. Opening Balance, Audit Count, Damage):", "Authorized Stock & Cost Adjustment") || "Manual Adjustment";

    if (newStock !== prevStock) {
      await ShalomERPCore.setLiveStock(prod.id, newStock);
      await ShalomERPCore.recordStockMovement({
        type: "ADJUSTMENT",
        productId: prod.id,
        productCode: prod.code || "",
        productName: prod.name,
        qtyDelta: newStock - prevStock,
        prevStock,
        newStock,
        unitCost: newCostStr !== "" ? Number(newCostStr) : meta.purchasePrice,
        reason,
        staffName: "Admin"
      });
    }
    if (newCostStr !== "" && !isNaN(Number(newCostStr))) {
      await ShalomERPCore.setProductCostOverride(prod.id, Number(newCostStr), meta.hsnCode, meta.gstRate);
    }
    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderValuationModule();
  }

  function updateValuationTableOnly() {
    const tbody = document.getElementById("valTableBody");
    const info = document.getElementById("valCountInfo");
    if (!tbody) return renderValuationModule();
    const products = getProducts();
    const rows = [];
    products.forEach(p => {
      const qty = ShalomERPCore.getLiveStock(p);
      const meta = ShalomERPCore.getProductCostMeta(p);
      const retailPrice = Number(p.price) || 0;
      const retailVal = qty * retailPrice;
      const costVal = meta.isAvailable ? qty * meta.purchasePrice : 0;
      const cat = p.categoryName || p.category || "Other";
      const matchSearch = !state.valSearch || p.name.toLowerCase().includes(state.valSearch) || (p.code || "").toLowerCase().includes(state.valSearch);
      const matchCat = state.valCategory === "ALL" || cat === state.valCategory;
      const matchFilter = state.valFilter === "ALL" || (state.valFilter === "MISSING_COST" && !meta.isAvailable) || (state.valFilter === "LOW_STOCK" && qty <= meta.lowStockAlert);
      if (matchSearch && matchCat && matchFilter) rows.push({ p, qty, meta, retailPrice, retailVal, costVal });
    });
    tbody.innerHTML = rows.slice(0, 120).map(({ p, qty, meta, retailPrice, retailVal, costVal }) => `
      <tr>
        <td><strong>${esc(p.name)}</strong><br><small style="color:#94a3b8;">${esc(p.code || p.id)} | HSN: ${esc(meta.hsnCode || "N/A")}</small></td>
        <td>${qty}</td>
        <td>${meta.isAvailable ? fmt(meta.purchasePrice) : '<span class="kpi-badge badge-payable">Unavailable</span>'}</td>
        <td>${fmt(retailPrice)}</td>
        <td><strong>${meta.isAvailable ? fmt(costVal) : "—"}</strong></td>
        <td>${fmt(retailVal)}</td>
        <td><button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.promptStockCostAdjust('${esc(p.id)}')">✏️ Adjust</button></td>
      </tr>`).join("");
    if (info) info.textContent = `Showing top ${Math.min(120, rows.length)} of ${rows.length} matching items.`;
  }

  let adminScannerInstance = null;
  async function openAdminBarcodeScanner() {
    const modal = document.getElementById("adminCamScannerModal");
    const status = document.getElementById("adminCamStatus");
    if (!modal || typeof Html5Qrcode === "undefined") {
      alert("Camera barcode scanner is not available.");
      return;
    }
    modal.classList.add("open");
    if (status) status.textContent = "📷 Starting camera... Point at product barcode.";
    try {
      adminScannerInstance = new Html5Qrcode("adminQrReader");
      await adminScannerInstance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 140 } },
        (decodedText) => {
          const code = String(decodedText || "").trim();
          if (!code) return;
          closeAdminBarcodeScanner();
          state.valSearch = code.toLowerCase();
          const inp = document.getElementById("valSearchInput");
          if (inp) inp.value = code;
          updateValuationTableOnly();
          const prod = getProducts().find(p => String(p.code || "").trim().toLowerCase() === state.valSearch || String(p.id || "").toLowerCase() === state.valSearch);
          if (prod) {
            promptStockCostAdjust(prod.id);
          } else {
            alert(`Scanned "${code}" — filtered in table.`);
          }
        },
        () => {}
      );
    } catch (err) {
      if (status) status.textContent = "⚠️ Camera error: " + err.message;
    }
  }

  async function closeAdminBarcodeScanner() {
    const modal = document.getElementById("adminCamScannerModal");
    if (adminScannerInstance) {
      try { await adminScannerInstance.stop(); adminScannerInstance.clear(); } catch (e) {}
      adminScannerInstance = null;
    }
    if (modal) modal.classList.remove("open");
  }

  // =========================================================================
  // 6, 7 & 10. CUSTOMER & SUPPLIER LEDGERS + PAYMENTS & COLLECTIONS
  // =========================================================================
  function renderLedgersModule() {
    const el = document.getElementById("erpPanel_ledgers");
    if (!el) return;
    const allParties = getAllParties();
    const payments = getPayments();

    const filtered = allParties.filter(p => {
      const bal = Number(p.pendingAmount) || 0;
      if (!state.ledgerShowZero && bal <= 0) return false;
      if (state.ledgerType !== "ALL" && p.type !== state.ledgerType) return false;
      if (state.ledgerSearch && !(p.name || "").toLowerCase().includes(state.ledgerSearch) && !(p.mobile || "").includes(state.ledgerSearch)) return false;
      return true;
    }).sort((a, b) => (Number(b.pendingAmount) || 0) - (Number(a.pendingAmount) || 0));

    const partyRows = filtered.slice(0, 100).map(p => `
      <tr>
        <td><strong>${esc(p.name)}</strong><br><small style="color:#94a3b8;">${esc(p.mobile || "No Phone")} • ${esc(p.location || "Gorakhpur")}</small></td>
        <td><span class="kpi-badge ${p.type === 'Customer' ? 'badge-receivable' : 'badge-payable'}">${esc(p.type)}</span></td>
        <td style="font-weight:800; color:${p.type === 'Customer' ? '#38bdf8' : '#f87171'};">${fmt(p.pendingAmount)}</td>
        <td>
          <button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.recordPartyPayment('${esc(p.id)}')">💳 Pay / Collect</button>
          <button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.adjustOpeningBalance('${esc(p.id)}')">⚖️ Opening Bal</button>
        </td>
      </tr>`).join("");

    const payRows = payments.slice(0, 30).map(pm => `
      <tr>
        <td>${esc(pm.date)}</td>
        <td><span class="kpi-badge ${pm.type === 'COLLECTION' ? 'badge-receivable' : 'badge-payable'}">${esc(pm.type)}</span></td>
        <td><strong>${esc(pm.partyName)}</strong></td>
        <td>${esc(pm.mode)}</td>
        <td><strong>${fmt(pm.amount)}</strong></td>
        <td style="font-size:0.78rem;">${esc(pm.notes || "-")}</td>
      </tr>`).join("");

    el.innerHTML = `
      <div class="erp-grid-2">
        <div class="erp-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <h3 class="erp-card-title" style="margin:0;">📒 Customer &amp; Supplier Directory (${allParties.length} total)</h3>
            <button class="hero-btn primary" onclick="ShalomAdminERP.addNewPartyPrompt()">+ Add Party</button>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; align-items:center;">
            <input type="text" class="erp-input" style="flex:1;" placeholder="Search name or mobile..." value="${esc(state.ledgerSearch)}" oninput="ShalomAdminERP.setLedgerFilter('ledgerSearch', this.value.toLowerCase())">
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setLedgerFilter('ledgerType', this.value)">
              <option value="ALL" ${state.ledgerType === "ALL" ? "selected" : ""}>All</option>
              <option value="Customer" ${state.ledgerType === "Customer" ? "selected" : ""}>Customers</option>
              <option value="Supplier" ${state.ledgerType === "Supplier" ? "selected" : ""}>Suppliers</option>
            </select>
            <label style="font-size:0.8rem; color:#cbd5e1; display:flex; align-items:center; gap:4px; cursor:pointer;">
              <input type="checkbox" ${state.ledgerShowZero ? "checked" : ""} onchange="ShalomAdminERP.setLedgerFilter('ledgerShowZero', this.checked)"> Show Zero Balances
            </label>
          </div>
          <div style="overflow-x:auto; max-height:460px;">
            <table class="erp-table">
              <thead><tr><th>Party</th><th>Type</th><th>Pending Due</th><th>Actions</th></tr></thead>
              <tbody id="ledgerTableBody">${partyRows || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px;">No matching parties.</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="erp-card">
          <h3 class="erp-card-title">💳 Payment &amp; Collection Register (${payments.length})</h3>
          <div style="overflow-x:auto; max-height:500px;">
            <table class="erp-table">
              <thead><tr><th>Date</th><th>Type</th><th>Party</th><th>Mode</th><th>Amount</th><th>Notes</th></tr></thead>
              <tbody>${payRows || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">No collections or payouts recorded yet.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  async function recordPartyPayment(partyId) {
    const parties = getAllParties();
    const party = parties.find(p => p.id === partyId);
    if (!party) return;
    const amtStr = prompt(`Record ${party.type === "Customer" ? "Collection from" : "Payout to"} ${party.name}\nCurrent Due: ${fmt(party.pendingAmount)}\nEnter Amount (₹):`, String(party.pendingAmount || 0));
    if (amtStr === null) return;
    const amt = Number(amtStr);
    if (isNaN(amt) || amt <= 0) return alert("Invalid amount.");
    const mode = prompt("Payment Mode (Cash / UPI / Bank):", "UPI") || "UPI";
    const notes = prompt("Reference / UTR / Receipt Notes:", "") || "";

    party.pendingAmount = Math.max(0, Math.round(((Number(party.pendingAmount) || 0) - amt) * 100) / 100);
    party.lastTransactionDate = new Date().toISOString().slice(0, 10);
    saveAllParties(parties);
    await ShalomERPCore.firebasePut("parties", party.id, party);

    await ShalomERPCore.savePaymentRecord({
      type: party.type === "Customer" ? "COLLECTION" : "PAYOUT",
      partyId: party.id,
      partyName: party.name,
      partyType: party.type,
      amount: amt,
      mode,
      notes,
      date: new Date().toISOString().slice(0, 10)
    });

    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderLedgersModule();
    alert(`✅ ${fmt(amt)} recorded for ${party.name}.`);
  }

  async function adjustOpeningBalance(partyId) {
    const parties = getAllParties();
    const party = parties.find(p => p.id === partyId);
    if (!party) return;
    const valStr = prompt(`Authorized Opening / Balance Adjustment for ${party.name} (Current: ${fmt(party.pendingAmount)}):`, String(party.pendingAmount || 0));
    if (valStr === null) return;
    const val = Math.max(0, Number(valStr));
    if (isNaN(val)) return alert("Invalid amount.");
    party.pendingAmount = Math.round(val * 100) / 100;
    saveAllParties(parties);
    await ShalomERPCore.firebasePut("parties", party.id, party);
    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderLedgersModule();
  }

  async function addNewPartyPrompt() {
    const name = prompt("Enter Party Full Name:");
    if (!name || !name.trim()) return;
    const typeInput = prompt("Type (Customer or Supplier):", "Customer");
    const type = (typeInput || "").toLowerCase().includes("sup") ? "Supplier" : "Customer";
    const mobile = prompt("Mobile Number (10 digits):", "") || "";
    const bal = Number(prompt("Opening Balance Due (₹):", "0")) || 0;

    const parties = getAllParties();
    const newParty = {
      id: `pty-${Date.now()}`,
      name: name.trim(),
      mobile: mobile.replace(/\D/g, "").slice(-10),
      type,
      location: "Gorakhpur",
      openingBalance: bal,
      pendingAmount: bal,
      lastTransactionDate: new Date().toISOString().slice(0, 10),
      source: "ERP"
    };
    parties.unshift(newParty);
    saveAllParties(parties);
    await ShalomERPCore.firebasePut("parties", newParty.id, newParty);
    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderLedgersModule();
  }

  // =========================================================================
  // 11. GST ACCOUNTING (OUTPUT GST & INPUT TAX CREDIT)
  // =========================================================================
  function renderGSTModule() {
    const el = document.getElementById("erpPanel_gst");
    if (!el) return;
    const bills = filterByDateRange(getBills(), state.dateFrom, state.dateTo);
    const purchases = filterByDateRange(getPurchases(), state.dateFrom, state.dateTo);
    const prodMap = new Map(getProducts().map(p => [p.id, p]));

    const outSlabs = {};
    let outTaxable = 0, outCGST = 0, outSGST = 0;

    bills.forEach(b => {
      if (Array.isArray(b.items) && b.items.length) {
        b.items.forEach(it => {
          const prod = prodMap.get(it.id || it.productId);
          const meta = prod ? ShalomERPCore.getProductCostMeta(prod) : { gstRate: Number(it.gstRate || 0), salesTaxInclusive: "Inclusive" };
          const rate = Number(it.gstRate ?? meta.gstRate ?? 0);
          const amt = Number(it.subtotal) || ((Number(it.unitPrice) || 0) * (Number(it.quantity) || 1));
          const g = ShalomERPCore.calculateGSTBreakdown(amt, rate, meta.salesTaxInclusive !== "Exclusive");
          outTaxable += g.taxableValue;
          outCGST += g.cgst;
          outSGST += g.sgst;
          if (!outSlabs[rate]) outSlabs[rate] = { rate, taxable: 0, cgst: 0, sgst: 0, total: 0 };
          outSlabs[rate].taxable += g.taxableValue;
          outSlabs[rate].cgst += g.cgst;
          outSlabs[rate].sgst += g.sgst;
          outSlabs[rate].total += g.grossTotal;
        });
      }
    });

    let inTaxable = 0, inCGST = 0, inSGST = 0;
    purchases.forEach(p => {
      inTaxable += Number(p.taxableTotal) || 0;
      const half = (Number(p.gstTotal) || 0) / 2;
      inCGST += half;
      inSGST += half;
    });

    const outTotalTax = outCGST + outSGST;
    const inTotalTax = inCGST + inSGST;
    const netPayable = outTotalTax - inTotalTax;

    const slabRows = Object.values(outSlabs).sort((a, b) => a.rate - b.rate).map(s => `
      <tr>
        <td><strong>${s.rate}% GST</strong></td>
        <td>${fmt(s.taxable)}</td>
        <td>${fmt(s.cgst)}</td>
        <td>${fmt(s.sgst)}</td>
        <td><strong>${fmt(s.total)}</strong></td>
      </tr>`).join("");

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h3 class="erp-card-title" style="margin:0;">🏛️ GST Accounting Summary (GSTIN: 09AABCS7379R1ZM)</h3>
          <button class="hero-btn primary" onclick="ShalomAdminERP.exportGSTCSV()">⬇️ Export GST Summary CSV</button>
        </div>
        <div class="erp-kpi-strip" style="margin-top:12px;">
          <div class="erp-stat-pill"><span>Output Taxable Sales</span><strong>${fmt(outTaxable)}</strong></div>
          <div class="erp-stat-pill"><span>Output GST (CGST+SGST)</span><strong style="color:#fbbf24;">${fmt(outTotalTax)}</strong></div>
          <div class="erp-stat-pill"><span>Input Tax Credit (ITC)</span><strong style="color:#34d399;">${fmt(inTotalTax)}</strong></div>
          <div class="erp-stat-pill"><span>Net GST Payable</span><strong style="color:${netPayable > 0 ? '#f87171' : '#34d399'};">${fmt(netPayable)}</strong></div>
        </div>
      </div>

      <div class="erp-grid-2">
        <div class="erp-card">
          <h3 class="erp-card-title">📤 GSTR-1 Output Tax by GST Slab</h3>
          <table class="erp-table">
            <thead><tr><th>Slab</th><th>Taxable Value</th><th>CGST</th><th>SGST</th><th>Invoice Total</th></tr></thead>
            <tbody>${slabRows || '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:20px;">No itemized bills found.</td></tr>'}</tbody>
          </table>
        </div>
        <div class="erp-card">
          <h3 class="erp-card-title">📥 GSTR-3B Input Tax Credit (Purchases)</h3>
          <table class="erp-table">
            <tbody>
              <tr><td>Total Purchase Invoices</td><td style="text-align:right;"><strong>${purchases.length}</strong></td></tr>
              <tr><td>Total Taxable Purchases</td><td style="text-align:right;"><strong>${fmt(inTaxable)}</strong></td></tr>
              <tr><td>Input CGST</td><td style="text-align:right;">${fmt(inCGST)}</td></tr>
              <tr><td>Input SGST</td><td style="text-align:right;">${fmt(inSGST)}</td></tr>
              <tr style="background:rgba(16,185,129,0.1);"><td><strong>Total Eligible ITC</strong></td><td style="text-align:right; color:#34d399;"><strong>${fmt(inTotalTax)}</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>`;
  }

  // =========================================================================
  // 16. DATA EXPORT, BACKUP & PRINTING
  // =========================================================================
  function renderBackupModule() {
    const el = document.getElementById("erpPanel_backup");
    if (!el) return;
    el.innerHTML = `
      <div class="erp-card">
        <h3 class="erp-card-title">💾 Data Backup, Export &amp; Printing Center</h3>
        <p style="color:#cbd5e1; font-size:0.88rem; margin-bottom:16px;">Download complete JSON backups of your live store database or export clean CSV spreadsheets for your Chartered Accountant &amp; Excel.</p>
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(230px, 1fr)); gap:12px;">
          <button class="hero-btn primary" onclick="ShalomERPCore.createFullBackupJSON()">📦 Download Full JSON Backup</button>
          <button class="hero-btn" onclick="ShalomAdminERP.exportSalesBillsCSV()">🧾 Export Sales Bills CSV</button>
          <button class="hero-btn" onclick="ShalomAdminERP.exportStaffSalesCSV()">👥 Export Staff-Wise Sales CSV</button>
          <button class="hero-btn" onclick="ShalomAdminERP.exportPurchasesCSV()">📥 Export Purchases CSV</button>
          <button class="hero-btn" onclick="ShalomAdminERP.exportValuationCSV()">🏷️ Export Inventory Valuation CSV</button>
          <button class="hero-btn" onclick="ShalomAdminERP.exportGSTCSV()">🏛️ Export GST Summary CSV</button>
          <button class="hero-btn" onclick="window.print()">🖨️ Print Current View (A4)</button>
        </div>
      </div>`;
  }

  // CSV Exports
  function exportPurchasesCSV() {
    const rows = getPurchases().map(p => [p.billNo, p.date, p.supplierName, (p.items || []).length, p.taxableTotal, p.gstTotal, p.grandTotal, p.paymentStatus]);
    ShalomERPCore.exportToCSV("shalom_purchases.csv", ["Bill No", "Date", "Supplier", "Items", "Taxable", "ITC GST", "Grand Total", "Status"], rows);
  }

  function exportSalesBillsCSV() {
    const rows = getBills().map(b => [b.billNo, b.formattedDate || b.date, b.customerName, b.customerPhone || "", b.staffName || "", b.paymentMode, b.subtotal || b.grandTotal, b.discount || 0, b.grandTotal, b.status]);
    ShalomERPCore.exportToCSV("shalom_sales_bills.csv", ["Bill No", "Date", "Customer", "Phone", "Staff", "Payment Mode", "Subtotal", "Discount", "Grand Total", "Status"], rows);
  }

  function exportStaffSalesCSV() {
    const map = {};
    getBills().forEach(b => {
      const s = b.staffName || b.createdByStaff || "Admin";
      if (!map[s]) map[s] = { s, bills: 0, sales: 0, discount: 0 };
      map[s].bills++;
      map[s].sales += Number(b.grandTotal) || 0;
      map[s].discount += Number(b.discount) || 0;
    });
    const rows = Object.values(map).map(x => [x.s, x.bills, x.discount.toFixed(2), x.sales.toFixed(2)]);
    ShalomERPCore.exportToCSV("shalom_staff_sales.csv", ["Staff Name", "Bills Count", "Discounts", "Total Sales"], rows);
  }

  function exportValuationCSV() {
    const rows = getProducts().map(p => {
      const qty = ShalomERPCore.getLiveStock(p);
      const m = ShalomERPCore.getProductCostMeta(p);
      return [p.id, p.code, p.name, p.categoryName, m.hsnCode, qty, m.isAvailable ? m.purchasePrice : "Unavailable", p.price, m.isAvailable ? (qty * m.purchasePrice).toFixed(2) : "Unavailable", (qty * p.price).toFixed(2)];
    });
    ShalomERPCore.exportToCSV("shalom_inventory_valuation.csv", ["ID", "Code", "Name", "Category", "HSN", "Stock", "Purchase Cost", "Sale Price", "Cost Value", "Retail Value"], rows);
  }

  function exportPnLCSV(from, to) {
    const bills = filterByDateRange(getBills(), from, to);
    const expenses = filterByDateRange(getExpenses(), from, to);
    const netRev = bills.reduce((s, b) => s + (Number(b.grandTotal) || 0), 0);
    const exp = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    ShalomERPCore.exportToCSV(`shalom_pnl_${from}_${to}.csv`, ["Period", "Bills", "Net Revenue", "Operating Expenses"], [[`${from} to ${to}`, bills.length, netRev.toFixed(2), exp.toFixed(2)]]);
  }

  function exportGSTCSV() {
    const rows = getPurchases().map(p => ["INPUT_ITC", p.billNo, p.date, p.supplierName, p.taxableTotal, p.gstTotal, p.grandTotal]);
    getBills().forEach(b => rows.push(["OUTPUT_SALE", b.billNo, ShalomERPCore.parseRecordISODate(b), b.customerName, b.grandTotal, 0, b.grandTotal]));
    ShalomERPCore.exportToCSV("shalom_gst_register.csv", ["Type", "Bill No", "Date", "Party", "Taxable/Net", "GST", "Total"], rows);
  }

  global.ShalomAdminERP = {
    switchAdminTab,
    addPurchaseItem,
    updatePurchaseCartItem,
    removePurchaseCartItem,
    submitPurchaseInvoice,
    printPurchaseVoucher,
    importPurchaseFromXLS,
    importPurchaseFromPDF,
    downloadPurchaseXLSTemplate,
    setDateFilter(from, to, tab) { state.dateFrom = from; state.dateTo = to; switchAdminTab(tab); },
    setFY(y) { state.fyStartYear = Number(y); state.dateFrom = ""; state.dateTo = ""; renderPnLModule(); },
    setValFilter(k, v) { state[k] = v; if (k === "valSearch") updateValuationTableOnly(); else renderValuationModule(); },
    setLedgerFilter(k, v) {
      state[k] = v;
      if (k === "ledgerSearch") {
        const tbody = document.getElementById("ledgerTableBody");
        if (tbody) {
          const allParties = getAllParties();
          const filtered = allParties.filter(p => {
            const bal = Number(p.pendingAmount) || 0;
            if (!state.ledgerShowZero && bal <= 0) return false;
            if (state.ledgerType !== "ALL" && p.type !== state.ledgerType) return false;
            if (state.ledgerSearch && !(p.name || "").toLowerCase().includes(state.ledgerSearch) && !(p.mobile || "").includes(state.ledgerSearch)) return false;
            return true;
          }).sort((a, b) => (Number(b.pendingAmount) || 0) - (Number(a.pendingAmount) || 0));
          tbody.innerHTML = filtered.slice(0, 100).map(p => `
            <tr>
              <td><strong>${esc(p.name)}</strong><br><small style="color:#94a3b8;">${esc(p.mobile || "No Phone")} • ${esc(p.location || "Gorakhpur")}</small></td>
              <td><span class="kpi-badge ${p.type === 'Customer' ? 'badge-receivable' : 'badge-payable'}">${esc(p.type)}</span></td>
              <td style="font-weight:800; color:${p.type === 'Customer' ? '#38bdf8' : '#f87171'};">${fmt(p.pendingAmount)}</td>
              <td>
                <button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.recordPartyPayment('${esc(p.id)}')">💳 Pay / Collect</button>
                <button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.adjustOpeningBalance('${esc(p.id)}')">⚖️ Opening Bal</button>
              </td>
            </tr>`).join("") || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px;">No matching parties.</td></tr>';
          return;
        }
      }
      renderLedgersModule();
    },
    openAdminBarcodeScanner,
    closeAdminBarcodeScanner,
    promptStockCostAdjust,
    recordPartyPayment,
    adjustOpeningBalance,
    addNewPartyPrompt,
    exportPurchasesCSV,
    exportSalesBillsCSV,
    exportStaffSalesCSV,
    exportValuationCSV,
    exportPnLCSV,
    exportGSTCSV
  };
})(window);
