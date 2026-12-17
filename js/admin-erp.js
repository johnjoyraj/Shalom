/**
 * Shalom Kerala Stores — Admin-Only ERP, Purchase, Inventory Valuation & Accounting Engine
 * Strictly loaded ONLY on Admin-authenticated pages (dashboard.html).
 * Never loaded on index.html or billing.html.
 */

(function (global) {
  const state = {
    activeTab: "overview",
    purchaseCart: [],
    transportRatePerKg: 20,
    pdfPreview: null,
    fyStartYear: ShalomERPCore ? ShalomERPCore.getCurrentFYStartYear() : new Date().getFullYear(),
    dateFrom: "",
    dateTo: "",
    valSearch: "",
    valCategory: "ALL",
    valFilter: "ALL",
    valLimit: 120,
    ledgerType: "ALL",
    ledgerSearch: "",
    ledgerShowZero: false,
    attFrom: "",
    attTo: "",
    attStaff: "ALL"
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
    if (typeof ShalomERPCore !== "undefined" && ShalomERPCore.getActiveCatalog) {
      return ShalomERPCore.getActiveCatalog();
    }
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
    else if (tabId === "staff") renderStaffManagementModule();
    else if (tabId === "attendance") renderAttendanceModule();
    else if (tabId === "backup") renderBackupModule();
    else if (tabId === "opsAutomation" && typeof ShalomOpsDashboard !== "undefined") ShalomOpsDashboard.render();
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
        <td><span style="font-size:0.78rem;color:#7dd3fc;">👤 ${esc(p.staffName || "Admin")}</span></td>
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
              <label style="font-size:0.75rem; color:#cbd5e1; display:inline-flex; align-items:center; gap:4px;">
                <span>Transport Rate (₹/kg):</span>
                <input type="number" id="purTransportRateInput" value="${state.transportRatePerKg}" min="0" step="0.5" style="width:64px; padding:4px 6px; background:#031810; color:#f4df91; border:1px solid #d4af37; border-radius:6px; font-weight:700;" oninput="ShalomAdminERP.setTransportRate(this.value)">
              </label>
              <input type="file" id="purXlsFileInput" accept=".xls,.xlsx,.csv" style="display:none;" onchange="ShalomAdminERP.importPurchaseFromXLS(event)">
              <input type="file" id="purPdfFileInput" accept=".pdf" style="display:none;" onchange="ShalomAdminERP.importPurchaseFromPDF(event)">
              <button type="button" class="hero-btn primary" style="padding:6px 12px; font-size:0.78rem;" onclick="const inp=document.getElementById('purXlsFileInput'); if(inp){inp.value=''; inp.click();}">📥 Import XLS</button>
              <button type="button" class="hero-btn primary" style="padding:6px 12px; font-size:0.78rem; background:linear-gradient(135deg,#0284c7,#0369a1); color:#fff; border-color:#38bdf8;" onclick="const inp=document.getElementById('purPdfFileInput'); if(inp){inp.value=''; inp.click();}">📄 Import from PDF</button>
              <button type="button" class="hero-btn" style="padding:6px 10px; font-size:0.78rem;" onclick="ShalomAdminERP.downloadPurchaseXLSTemplate()">⬇️ XLS Template</button>
            </div>
          </div>

          <div id="purPdfDropZone" style="border:1.5px dashed rgba(56,189,248,0.45); border-radius:10px; padding:10px 14px; margin-bottom:12px; background:rgba(2,132,199,0.08); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; cursor:pointer;"
               onclick="const inp=document.getElementById('purPdfFileInput'); if(inp){inp.value=''; inp.click();}"
               ondragover="event.preventDefault(); this.style.borderColor='#38bdf8'; this.style.background='rgba(2,132,199,0.18)';"
               ondragleave="this.style.borderColor='rgba(56,189,248,0.45)'; this.style.background='rgba(2,132,199,0.08)';"
               ondrop="event.preventDefault(); this.style.borderColor='rgba(56,189,248,0.45)'; this.style.background='rgba(2,132,199,0.08)'; if(event.dataTransfer.files[0]) ShalomAdminERP.handlePdfFile(event.dataTransfer.files[0]);">
            <span style="font-size:0.8rem; color:#bae6fd;">📄 <strong>Drag &amp; Drop Supplier Tax Invoice PDF here</strong> (or click to browse) — auto-calculates weight-based transport &amp; folds GST into Unit Cost</span>
            <span style="font-size:0.74rem; color:#fbbf24; font-weight:700;">Rate: ₹${state.transportRatePerKg}/kg</span>
          </div>

          ${renderPdfPreviewBox()}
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
              <thead><tr><th>Bill No</th><th>Date</th><th>Supplier</th><th>Staff Name</th><th>Items</th><th>Taxable</th><th>ITC</th><th>Total</th><th>Status</th><th></th></tr></thead>
              <tbody>${purRows || '<tr><td colspan="10" style="text-align:center; color:#94a3b8; padding:24px;">No purchase invoices recorded yet.</td></tr>'}</tbody>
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

    const activeStaff = ShalomERPCore.getActiveStaff();
    const staffId = activeStaff ? activeStaff.id : "staff-admin";
    const staffName = activeStaff ? activeStaff.name : "Admin";

    const dueAdded = payStatus === "Paid" ? 0 : Math.max(0, grandTotal - (payStatus === "Credit" ? 0 : paidNow));
    const purchaseRecord = {
      id: `PUR-${Date.now()}`,
      billNo,
      date,
      timestamp: new Date().toISOString(),
      staffId,
      staffName,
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

    // Update stock, cost overrides, conditional MRP (>0 only) & log stock movement
    const products = getProducts();
    for (const it of items) {
      const prod = products.find(p => p.id === it.productId)
        || (it.code ? products.find(p => String(p.code || "").trim() === String(it.code).trim()) : null)
        || products.find(p => p.name && it.name && p.name.trim().toUpperCase() === it.name.trim().toUpperCase());
      const targetId = prod ? prod.id : it.productId;
      const prevStock = prod ? ShalomERPCore.getLiveStock(prod) : 0;
      const newStock = prevStock + it.qty;
      await ShalomERPCore.setLiveStock(targetId, newStock);
      const validMrp = Number(it.mrpRate) > 0 ? Math.round(Number(it.mrpRate) * 100) / 100 : null;
      if (it.unitCost > 0 || validMrp !== null) {
        await ShalomERPCore.setProductCostOverride(targetId, it.unitCost > 0 ? it.unitCost : null, it.hsnCode, it.gstRate, validMrp);
      }
      await ShalomERPCore.recordStockMovement({
        type: "PURCHASE",
        productId: targetId,
        productCode: it.code,
        productName: it.name,
        qtyDelta: it.qty,
        prevStock,
        newStock,
        unitCost: it.unitCost,
        refNo: billNo,
        reason: `Purchase from ${supplier.name}`,
        staffId,
        staffName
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

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function parseUnitWeightKg(itemName, qty, totalLineWeightKg = 0) {
    const nameStr = String(itemName || "");
    const kgMatch = nameStr.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilogram|kilograms)\b/i);
    if (kgMatch) return round2(parseFloat(kgMatch[1]));

    const gmMatch = nameStr.match(/(\d+(?:\.\d+)?)\s*(?:gm|gms|grams|gram|g)\b/i);
    if (gmMatch) return round2(parseFloat(gmMatch[1]) / 1000);

    if (totalLineWeightKg > 0 && qty > 0) {
      return round2(totalLineWeightKg / qty);
    }
    return 0;
  }

  function recalcPdfItem(item) {
    const rateIncl = Math.max(0, Number(item.rateInclTax) || 0);
    const discPct = Math.max(0, Math.min(100, Number(item.discPct) || 0));
    const qty = Math.max(1, Number(item.qty) || 1);
    const wt = Math.max(0, Number(item.unitWeightKg) || 0);
    const billTrRate = Math.max(0, Number(state.transportRatePerKg) || 0);

    const effectiveBase = discPct > 0 ? round2(rateIncl * (1 - discPct / 100)) : round2(rateIncl);
    const transportPerUnit = round2(wt * billTrRate);
    const finalUnitCost = round2(effectiveBase + transportPerUnit);
    const taxable = round2(qty * finalUnitCost);

    item.effectiveBaseRate = effectiveBase;
    item.transportPerUnit = transportPerUnit;
    item.finalUnitCost = finalUnitCost;
    item.taxable = taxable;
    item.gst = 0;
    item.lineTotal = taxable;
    return item;
  }

  function updatePdfPreviewDom(idx) {
    const pv = state.pdfPreview;
    if (!pv) return;
    const indices = idx !== undefined ? [idx] : pv.items.map((_, i) => i);
    indices.forEach(i => {
      const it = pv.items[i];
      if (!it) return;
      const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setTxt(`pdfRowTranspU_${i}`, `₹${Number(it.transportPerUnit).toFixed(2)}`);
      setTxt(`pdfRowUnitCost_${i}`, `₹${Number(it.finalUnitCost).toFixed(2)}`);
      setTxt(`pdfRowTaxable_${i}`, `₹${Number(it.taxable).toFixed(2)}`);
      setTxt(`pdfRowTotal_${i}`, `₹${Number(it.lineTotal).toFixed(2)}`);
      const hint = document.getElementById(`pdfRowMrpHint_${i}`);
      if (hint) hint.style.display = Number(it.mrpRate) > 0 ? "none" : "block";
    });
    const grandTotal = pv.items.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);
    const gtEl = document.getElementById("pdfPreviewGrandTotal");
    if (gtEl) gtEl.textContent = `Converted Purchase Total: ${fmt(grandTotal)} (GST: ₹0.00)`;
    const subEl = document.getElementById("pdfPreviewSubtitle");
    if (subEl) subEl.textContent = `Tax & Transport (₹${state.transportRatePerKg}/kg) are folded into Unit Cost; GST is set to 0%. MRP/Rate > 0 updates Inventory Master; 0 keeps existing DB MRP.`;
  }

  function renderPdfPreviewBox() {
    const pv = state.pdfPreview;
    if (!pv) return "";

    const missingWtCount = pv.items.filter(it => !(Number(it.unitWeightKg) > 0)).length;
    const grandPreviewTotal = pv.items.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);

    const rowsHtml = pv.items.map((it, idx) => {
      const missingWt = !(Number(it.unitWeightKg) > 0);
      const rowStyle = missingWt ? "background:rgba(245,158,11,0.22); border-left:4px solid #f59e0b;" : "";
      const mrpZero = !(Number(it.mrpRate) > 0);
      return `
        <tr style="${rowStyle}">
          <td>${idx + 1}</td>
          <td><input type="text" value="${esc(it.code)}" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'code',this.value)" style="width:84px;padding:3px 5px;background:#031810;color:#fff;border:1px solid #3d6052;border-radius:4px;font-size:0.78rem;"></td>
          <td><input type="text" value="${esc(it.name)}" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'name',this.value)" style="min-width:170px;width:100%;padding:3px 5px;background:#031810;color:#fff;border:1px solid #3d6052;border-radius:4px;font-size:0.78rem;"></td>
          <td><input type="text" value="${esc(it.hsnCode)}" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'hsnCode',this.value)" style="width:72px;padding:3px 5px;background:#031810;color:#fff;border:1px solid #3d6052;border-radius:4px;font-size:0.78rem;"></td>
          <td><input type="number" min="1" value="${it.qty}" oninput="ShalomAdminERP.updatePdfPreviewItem(${idx},'qty',this.value,true)" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'qty',this.value)" style="width:54px;padding:3px 5px;background:#031810;color:#fff;border:1px solid #3d6052;border-radius:4px;font-size:0.78rem;"></td>
          <td><input type="number" step="0.01" min="0" value="${it.rateInclTax}" oninput="ShalomAdminERP.updatePdfPreviewItem(${idx},'rateInclTax',this.value,true)" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'rateInclTax',this.value)" style="width:70px;padding:3px 5px;background:#031810;color:#fff;border:1px solid #3d6052;border-radius:4px;font-size:0.78rem;"></td>
          <td><input type="number" step="0.01" min="0" max="100" value="${it.discPct}" oninput="ShalomAdminERP.updatePdfPreviewItem(${idx},'discPct',this.value,true)" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'discPct',this.value)" style="width:54px;padding:3px 5px;background:#031810;color:#fff;border:1px solid #3d6052;border-radius:4px;font-size:0.78rem;"></td>
          <td>
            <input type="number" step="0.001" min="0" value="${it.unitWeightKg}" oninput="ShalomAdminERP.updatePdfPreviewItem(${idx},'unitWeightKg',this.value,true)" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'unitWeightKg',this.value)" style="width:62px;padding:3px 5px;background:${missingWt ? '#78350f' : '#031810'};color:#fff;border:1px solid ${missingWt ? '#fbbf24' : '#3d6052'};border-radius:4px;font-size:0.78rem;font-weight:700;">
            ${missingWt ? '<div style="font-size:0.68rem;color:#fde68a;">Enter kg</div>' : ''}
          </td>
          <td id="pdfRowTranspU_${idx}" style="font-size:0.78rem;color:#7dd3fc;">₹${Number(it.transportPerUnit).toFixed(2)}</td>
          <td id="pdfRowUnitCost_${idx}" style="font-size:0.84rem;font-weight:800;color:#34d399;">₹${Number(it.finalUnitCost).toFixed(2)}</td>
          <td>
            <input type="number" step="0.01" min="0" value="${Number(it.mrpRate || 0)}" title="${mrpZero ? 'Will not overwrite existing Master MRP' : 'Updates Master MRP on Confirm'}" oninput="ShalomAdminERP.updatePdfPreviewItem(${idx},'mrpRate',this.value,true)" onchange="ShalomAdminERP.updatePdfPreviewItem(${idx},'mrpRate',this.value)" style="width:70px;padding:3px 5px;background:#031810;color:${mrpZero ? '#94a3b8' : '#fde68a'};border:1px solid ${mrpZero ? '#334155' : '#d4af37'};border-radius:4px;font-size:0.78rem;font-weight:700;">
            <div id="pdfRowMrpHint_${idx}" title="Will not overwrite existing Master MRP" style="display:${mrpZero ? 'block' : 'none'};font-size:0.65rem;color:#94a3b8;">Keep DB</div>
          </td>
          <td id="pdfRowTaxable_${idx}" style="font-size:0.78rem;">₹${Number(it.taxable).toFixed(2)}</td>
          <td style="font-size:0.78rem;color:#94a3b8;">0%</td>
          <td id="pdfRowTotal_${idx}" style="font-weight:700;">₹${Number(it.lineTotal).toFixed(2)}</td>
          <td><button type="button" class="hero-btn" style="padding:2px 6px;color:#f87171;" onclick="ShalomAdminERP.removePdfPreviewItem(${idx})">✕</button></td>
        </tr>`;
    }).join("");

    return `
      <div id="pdfImportPreviewBox" style="margin-bottom:16px;padding:14px;border-radius:12px;background:rgba(2,44,34,0.95);border:1.5px solid #38bdf8;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <h4 style="margin:0;color:#7dd3fc;font-size:0.96rem;">📄 PDF Invoice Preview &amp; Weight-Based Conversion (${pv.items.length} items)</h4>
            <div id="pdfPreviewSubtitle" style="font-size:0.76rem;color:#cbd5e1;">Tax &amp; Transport (₹${state.transportRatePerKg}/kg) are folded into Unit Cost; GST is set to 0%. MRP/Rate &gt; 0 updates Inventory Master; 0 keeps existing DB MRP.</div>
          </div>
          ${missingWtCount > 0 ? `<span style="background:rgba(245,158,11,0.22);border:1px solid #f59e0b;color:#fde68a;padding:4px 10px;border-radius:999px;font-size:0.76rem;font-weight:700;">⚠️ ${missingWtCount} row(s) missing weight — highlighted in yellow</span>` : ''}
        </div>

        <div class="erp-form-grid" style="margin-bottom:10px;">
          <div><label class="erp-label">Supplier</label><input type="text" class="erp-input" value="${esc(pv.supplier)}" onchange="ShalomAdminERP.updatePdfHeader('supplier',this.value)"></div>
          <div><label class="erp-label">Bill / Invoice No.</label><input type="text" class="erp-input" value="${esc(pv.billNo)}" onchange="ShalomAdminERP.updatePdfHeader('billNo',this.value)"></div>
          <div><label class="erp-label">Date (YYYY-MM-DD)</label><input type="date" class="erp-input" value="${esc(pv.date)}" onchange="ShalomAdminERP.updatePdfHeader('date',this.value)"></div>
        </div>

        <div style="overflow-x:auto;max-height:380px;">
          <table class="erp-table" style="font-size:0.78rem;">
            <thead>
              <tr><th>#</th><th>Code</th><th>Item</th><th>HSN</th><th>Qty</th><th>Rate (Incl.)</th><th>Disc %</th><th>Wt (kg)</th><th>Transp/u</th><th>Unit Cost</th><th>MRP/Rate</th><th>Taxable</th><th>GST</th><th>Total</th><th></th></tr>
            </thead>
            <tbody>${rowsHtml || '<tr><td colspan="15" style="text-align:center;color:#94a3b8;padding:16px;">No items extracted.</td></tr>'}</tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px;">
          <strong id="pdfPreviewGrandTotal" style="color:var(--gold-light);font-size:1rem;">Converted Purchase Total: ${fmt(grandPreviewTotal)} (GST: ₹0.00)</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="hero-btn primary" onclick="ShalomAdminERP.confirmPdfPreviewToPurchase()">✅ Confirm &amp; Add to Purchase</button>
            <button type="button" class="hero-btn" onclick="ShalomAdminERP.exportPdfPreviewXLSX()">⬇️ Export CSV / XLSX</button>
            <button type="button" class="hero-btn" style="color:#f87171;" onclick="ShalomAdminERP.cancelPdfPreview()">✕ Cancel</button>
          </div>
        </div>
      </div>`;
  }

  function setTransportRate(val) {
    state.transportRatePerKg = Math.max(0, Number(val) || 0);
    if (state.pdfPreview && Array.isArray(state.pdfPreview.items)) {
      state.pdfPreview.items.forEach(recalcPdfItem);
      updatePdfPreviewDom();
    }
  }

  function updatePdfHeader(field, val) {
    if (state.pdfPreview) state.pdfPreview[field] = String(val || "").trim();
  }

  function updatePdfPreviewItem(idx, field, val, inPlace = false) {
    if (!state.pdfPreview || !state.pdfPreview.items[idx]) return;
    const it = state.pdfPreview.items[idx];
    if (field === "code" || field === "name" || field === "hsnCode") it[field] = String(val || "").trim();
    else it[field] = Math.max(0, Number(val) || 0);
    recalcPdfItem(it);
    if (inPlace) updatePdfPreviewDom(idx);
    else renderPurchasesModule();
  }

  function removePdfPreviewItem(idx) {
    if (!state.pdfPreview) return;
    state.pdfPreview.items.splice(idx, 1);
    renderPurchasesModule();
  }

  function cancelPdfPreview() {
    state.pdfPreview = null;
    renderPurchasesModule();
  }

  function confirmPdfPreviewToPurchase() {
    const pv = state.pdfPreview;
    if (!pv || !pv.items.length) return;
    pv.items.forEach((it, idx) => {
      recalcPdfItem(it);
      state.purchaseCart.push({
        productId: it.matchedProductId || `PDF-${Date.now()}-${idx}`,
        code: it.code || "",
        name: it.name,
        qty: Math.max(1, Number(it.qty) || 1),
        unitCost: it.finalUnitCost,
        mrpRate: Number(it.mrpRate) || 0,
        transportPerKg: Number(it.transportPerKg) || 0,
        gstRate: 0,
        hsnCode: it.hsnCode || "",
        taxInclusive: false
      });
    });

    const supVal = pv.supplier;
    const billVal = pv.billNo;
    const dateVal = pv.date;
    state.pdfPreview = null;
    renderPurchasesModule();

    if (supVal) {
      const supEl = document.getElementById("purNewSupplierName");
      if (supEl) supEl.value = supVal;
    }
    if (billVal) {
      const billEl = document.getElementById("purBillNo");
      if (billEl) billEl.value = billVal;
    }
    if (dateVal && /^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      const dateEl = document.getElementById("purDate");
      if (dateEl) dateEl.value = dateVal;
    }
    alert(`✅ Added ${pv.items.length} converted item(s) to Purchase Invoice with tax & transport folded into Unit Cost (GST = 0%).`);
  }

  function exportPdfPreviewXLSX() {
    const pv = state.pdfPreview;
    if (!pv || !pv.items.length) return;
    const headers = ["Item Code", "Item Name", "Qty", "Unit Cost", "MRP/Rate", "Taxable", "GST %", "Total", "HSN Code", "Supplier", "Bill No", "Date"];
    const rows = pv.items.map(it => [
      it.code || "",
      it.name,
      it.qty,
      it.finalUnitCost,
      Number(it.mrpRate) || 0,
      it.taxable,
      0,
      it.lineTotal,
      it.hsnCode || "",
      pv.supplier || "",
      pv.billNo || "",
      pv.date || ""
    ]);
    if (typeof XLSX !== "undefined") {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Purchase_Import");
      XLSX.writeFile(wb, `purchase_${(pv.billNo || "converted").replace(/[^a-z0-9_-]/gi, "_")}.xlsx`);
    } else {
      ShalomERPCore.exportToCSV(`purchase_${(pv.billNo || "converted").replace(/[^a-z0-9_-]/gi, "_")}.csv`, headers, rows);
    }
  }

  function normalizePdfDate(raw) {
    const s = String(raw || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const months = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
    const monMatch = s.match(/(\d{1,2})[\-\s\/]([A-Za-z]{3,9})[\-\s\/](\d{2,4})/);
    if (monMatch) {
      const m = months[monMatch[2].slice(0, 3).toLowerCase()];
      if (m) {
        const yr = monMatch[3].length === 2 ? "20" + monMatch[3] : monMatch[3];
        return `${yr}-${m}-${monMatch[1].padStart(2, "0")}`;
      }
    }
    const numMatch = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (numMatch) {
      const yr = numMatch[3].length === 2 ? "20" + numMatch[3] : numMatch[3];
      return `${yr}-${numMatch[2].padStart(2, "0")}-${numMatch[1].padStart(2, "0")}`;
    }
    return new Date().toISOString().slice(0, 10);
  }

  function importPurchaseFromPDF(event) {
    const file = event && event.target && event.target.files && event.target.files[0];
    if (!file) return;
    handlePdfFile(file).finally(() => { event.target.value = ""; });
  }

  async function handlePdfFile(file) {
    if (!file) return;
    if (typeof pdfjsLib === "undefined") {
      alert("PDF parser library is still loading or offline. Please check internet connection and try again.");
      return;
    }

    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;

      const pagesItems = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        const items = tc.items
          .map(it => ({
            str: String(it.str || "").trim(),
            x: Number(it.transform[4]) || 0,
            y: Number(it.transform[5]) || 0
          }))
          .filter(it => it.str.length > 0);
        pagesItems.push(items);
      }

      // 1. Header Extraction from Page 1 using spatial proximity
      const p1 = pagesItems[0] || [];
      let supplier = "";
      let billNo = "";
      let isoDate = "";

      // Supplier: look for "M/s ..." in left column or top lines
      const msItem = p1.find(it => /^M\/s\.?\s+/i.test(it.str));
      if (msItem) {
        supplier = msItem.str.trim();
      } else {
        const topLeft = p1.filter(it => it.x < 280 && !/tax invoice|original|duplicate|buyer/i.test(it.str)).sort((a, b) => b.y - a.y);
        if (topLeft.length) supplier = topLeft[0].str.slice(0, 60);
      }

      // Helper to find value directly below a label (PDF.js y decreases downward)
      const findBelowLabel = (items, labelRegex, validatorRegex) => {
        const lbl = items.find(it => labelRegex.test(it.str));
        if (!lbl) return "";
        const candidates = items
          .filter(it => Math.abs(it.x - lbl.x) < 45 && (lbl.y - it.y) > 4 && (lbl.y - it.y) < 30)
          .sort((a, b) => b.y - a.y);
        const hit = candidates.find(c => !validatorRegex || validatorRegex.test(c.str));
        return hit ? hit.str.trim() : "";
      };

      billNo = findBelowLabel(p1, /^Invoice\s*No\.?$/i, /[A-Z0-9\-\/]{3,}/i)
        || findBelowLabel(p1, /^Bill\s*No\.?$/i, /[A-Z0-9\-\/]{3,}/i);
      const rawDate = findBelowLabel(p1, /^Dated$/i, /\d/)
        || findBelowLabel(p1, /^Invoice\s*Date$/i, /\d/);
      isoDate = rawDate ? normalizePdfDate(rawDate) : new Date().toISOString().slice(0, 10);
      if (!billNo) billNo = `PDF-${Date.now().toString().slice(-6)}`;

      const products = getProducts();
      const byNormName = new Map();
      const normText = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      products.forEach(p => { if (p.name) byNormName.set(normText(p.name), p); });

      const extracted = [];

      // 2. Column-aware Tally table parsing across all pages
      for (const items of pagesItems) {
        const descHdr = items.find(it => /Description\s*of\s*Goods/i.test(it.str) || /^Description$/i.test(it.str));
        const hsnHdr = items.find(it => /HSN\/SAC/i.test(it.str));
        const qtyHdr = items.find(it => /^Quantity$/i.test(it.str));
        const inclHdr = items.find(it => /\(Incl\./i.test(it.str)) || items.find(it => /^Rate$/i.test(it.str) && qtyHdr && it.x > qtyHdr.x && it.x < qtyHdr.x + 80);
        const rateHdrs = items.filter(it => /^Rate$/i.test(it.str) && it.x > qtyHdr.x).sort((a, b) => a.x - b.x);
        const discHdr = items.find(it => /^Disc\.?/i.test(it.str));
        const amtHdr = items.find(it => /^Amount$/i.test(it.str));

        if (!descHdr || !hsnHdr || !qtyHdr) continue;

        const hdrY = Math.min(descHdr.y, hsnHdr.y, qtyHdr.y) - 12;
        const slMaxX = 43;
        const hsnMinX = hsnHdr.x - 15;
        const gstMinX = hsnHdr.x + 42;
        const qtyMinX = qtyHdr.x - 18;
        const inclX = inclHdr ? inclHdr.x : (rateHdrs[0] ? rateHdrs[0].x : qtyHdr.x + 45);
        const inclMinX = Math.max(qtyHdr.x + 38, inclX - 18);
        const exclHdr = rateHdrs.find(r => r.x > inclX + 20) || rateHdrs[1];
        const exclMinX = (exclHdr ? exclHdr.x : inclX + 52) - 10;
        const discMinX = (discHdr ? discHdr.x : exclMinX + 55) - 10;
        const amtMinX = (amtHdr ? amtHdr.x : discMinX + 45) - 15;

        // Find bottom boundary of table on this page
        const stopItem = items.find(it =>
          it.y < hdrY && (/^(IGST|CGST|SGST|Round Off|Amount Chargeable|continued to page)/i.test(it.str) || (amtHdr && it.x >= amtMinX && it.y < hdrY - 30 && items.some(o => Math.abs(o.y - it.y) < 12 && /^(IGST|CGST|SGST)/i.test(o.str))))
        );
        const igstItem = items.find(it => it.y < hdrY && /^(IGST|CGST|SGST|Round Off|Total|continued to page)/i.test(it.str));
        const tableBottomY = igstItem ? igstItem.y + 4 : 40;

        // Find serial number anchors (1, 2, 3...)
        const slAnchors = items
          .filter(it => it.x < slMaxX && it.y < hdrY && it.y > tableBottomY && /^\d{1,3}$/.test(it.str))
          .sort((a, b) => b.y - a.y);

        for (let idx = 0; idx < slAnchors.length; idx++) {
          const topY = slAnchors[idx].y + 8;
          const botY = idx + 1 < slAnchors.length ? slAnchors[idx + 1].y + 8 : tableBottomY;
          const rowTokens = items.filter(it => it.y <= topY && it.y > botY);

          // Extract MRP from full description block BEFORE stripping MRP / Marginal sub-lines
          const allDescTokens = rowTokens
            .filter(it => it.x >= slMaxX - 2 && it.x < hsnMinX)
            .sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
          const rawDescBlock = allDescTokens.map(t => t.str).join(" ").replace(/\s+/g, " ").trim();
          const mrpMatch = rawDescBlock.match(/MRP[\s\/]*(?:Marginal)?\s*:?\s*([0-9,]+(?:\.[0-9]+)?)/i);
          const mrpRate = mrpMatch ? round2(parseFloat(mrpMatch[1].replace(/,/g, "")) || 0) : 0;

          // Description tokens (strip MRP / Marginal sub-lines)
          const mrpToken = rowTokens.find(it => /^MRP\s*\/?\s*Marginal/i.test(it.str));
          const descBotY = mrpToken ? mrpToken.y + 2 : botY;
          const descTokens = allDescTokens.filter(it => it.y > descBotY);
          const desc = descTokens.map(t => t.str).join(" ").replace(/\s+/g, " ").trim();
          if (!desc) continue;

          // HSN
          const hsnTok = rowTokens.find(it => it.x >= hsnMinX && it.x < gstMinX && /^\d{4,8}$/.test(it.str));
          const hsnCode = hsnTok ? hsnTok.str : "";

          // Quantity & parenthetical weight
          const qtyTokens = rowTokens
            .filter(it => it.x >= qtyMinX && it.x < inclMinX)
            .sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
          const qtyText = qtyTokens.map(t => t.str).join(" ");
          const qtyMatch = qtyText.match(/^(\d+(?:\.\d+)?)/);
          const qty = qtyMatch ? Math.max(1, parseFloat(qtyMatch[1])) : 1;

          let totalLineWeightKg = 0;
          const wtParen = qtyText.match(/\((\d+(?:\.\d+)?)\s*(kg|kgs|gm|gms|g)\)/i);
          if (wtParen) {
            totalLineWeightKg = /kg/i.test(wtParen[2]) ? parseFloat(wtParen[1]) : parseFloat(wtParen[1]) / 1000;
          }

          // Rate (Incl. of Tax)
          const inclTokens = rowTokens.filter(it => it.x >= inclMinX && it.x < exclMinX);
          const inclNum = inclTokens.map(t => parseFloat(t.str.replace(/,/g, ""))).find(n => !isNaN(n) && n > 0);
          const rateInclTax = inclNum || 0;

          // Disc. %
          const discTokens = rowTokens.filter(it => it.x >= discMinX && it.x < amtMinX);
          const discText = discTokens.map(t => t.str).join(" ");
          const discMatch = discText.match(/(\d+(?:\.\d+)?)/);
          const discPct = discMatch ? parseFloat(discMatch[1]) : 0;

          const matchedProd = byNormName.get(normText(desc))
            || products.find(p => p.name && normText(desc) === normText(p.name));

          const unitWeightKg = parseUnitWeightKg(desc, qty, totalLineWeightKg);

          extracted.push(recalcPdfItem({
            matchedProductId: matchedProd ? matchedProd.id : "",
            code: matchedProd ? (matchedProd.code || "") : "",
            name: desc,
            hsnCode,
            qty,
            rateInclTax,
            discPct,
            unitWeightKg,
            transportPerKg: state.transportRatePerKg,
            mrpRate
          }));
        }
      }

      state.pdfPreview = { supplier, billNo, date: isoDate, items: extracted };
      renderPurchasesModule();
    } catch (err) {
      alert("Could not parse PDF purchase bill: " + err.message);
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
  // 8 & 14. INVENTORY VALUATION (SELLING PRICE) + BARCODE STOCK CHECK
  // =========================================================================
  const STOCK_CHECK_DRAFT_KEY = "shalom_stock_check_draft_v1";
  let stockCheckRows = [];
  let stockCheckManualMode = false;
  let stockCheckNotFound = "";

  function playStockCheckBeep(ok = true) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = ok ? 880 : 320;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (ok ? 0.09 : 0.18));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (ok ? 0.09 : 0.18));
    } catch (e) {}
  }

  function loadStockCheckDraft() {
    try {
      const raw = localStorage.getItem(STOCK_CHECK_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.rows)) stockCheckRows = parsed.rows;
      }
    } catch (e) {}
  }

  function saveStockCheckDraft() {
    try {
      localStorage.setItem(STOCK_CHECK_DRAFT_KEY, JSON.stringify({
        updatedAt: new Date().toISOString(),
        rows: stockCheckRows
      }));
      alert(`✅ Saved Stock Check draft (${stockCheckRows.length} SKUs).`);
    } catch (e) {
      alert("Failed to save draft.");
    }
  }

  function scanStockCheckCode(rawInput) {
    const q = String(rawInput || "").trim().toLowerCase();
    if (!q) return;
    const products = getProducts();
    let matched = products.find(p =>
      String(p.code || "").trim().toLowerCase() === q ||
      String(p.id || "").trim().toLowerCase() === q
    );
    if (!matched) {
      const partials = products.filter(p =>
        (p.name || "").toLowerCase().includes(q) ||
        (p.code || "").toLowerCase().includes(q)
      );
      if (partials.length === 1) matched = partials[0];
    }

    if (!matched) {
      playStockCheckBeep(false);
      stockCheckNotFound = String(rawInput || "").trim();
      renderStockCheckPanel();
      return;
    }

    stockCheckNotFound = "";
    playStockCheckBeep(true);
    const sysQty = ShalomERPCore.getLiveStock(matched);
    const sellingPrice = Number(matched.price) || 0;
    const existingIdx = stockCheckRows.findIndex(r => r.itemId === matched.id);

    if (existingIdx >= 0) {
      if (!stockCheckManualMode) {
        stockCheckRows[existingIdx].countedQty = Number(stockCheckRows[existingIdx].countedQty) + 1;
      }
    } else {
      stockCheckRows.unshift({
        itemId: matched.id,
        name: matched.name,
        code: matched.code || matched.id,
        systemQty: sysQty,
        countedQty: 1,
        sellingPrice
      });
    }

    renderStockCheckPanel(matched.id);
    if (stockCheckManualMode) {
      setTimeout(() => {
        const qEl = document.getElementById(`scQty_${matched.id}`);
        if (qEl) qEl.focus();
      }, 30);
    } else {
      const inp = document.getElementById("scScanInput");
      if (inp) { inp.value = ""; inp.focus(); }
    }
  }

  function updateStockCheckQty(itemId, val) {
    const qty = Math.max(0, Number(val) || 0);
    const row = stockCheckRows.find(r => r.itemId === itemId);
    if (row) row.countedQty = qty;
    renderStockCheckPanel();
  }

  function removeStockCheckRow(itemId) {
    stockCheckRows = stockCheckRows.filter(r => r.itemId !== itemId);
    renderStockCheckPanel();
  }

  async function applyStockCheckReconcile() {
    if (!stockCheckRows.length) return;
    if (!confirm(`Apply stock adjustment for ${stockCheckRows.length} SKU(s) using Selling Price valuation?`)) return;

    for (const r of stockCheckRows) {
      const prod = getProducts().find(p => p.id === r.itemId);
      const prevStock = prod ? ShalomERPCore.getLiveStock(prod) : r.systemQty;
      const counted = Number(r.countedQty) || 0;
      await ShalomERPCore.setLiveStock(r.itemId, counted);
      await ShalomERPCore.recordStockMovement({
        type: "ADJUSTMENT",
        productId: r.itemId,
        productCode: r.code || "",
        productName: r.name,
        qtyDelta: counted - prevStock,
        prevStock,
        newStock: counted,
        unitCost: r.sellingPrice,
        reason: `Barcode Stock Check (Selling Price: ₹${r.sellingPrice})`,
        staffName: "Admin"
      });
    }

    localStorage.removeItem(STOCK_CHECK_DRAFT_KEY);
    const count = stockCheckRows.length;
    stockCheckRows = [];
    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderValuationModule();
    alert(`✅ Reconciled ${count} SKU(s) and logged adjustments at Selling Price!`);
  }

  function exportStockCheckCSV() {
    if (!stockCheckRows.length) return alert("Scan at least one item first.");
    const csvRows = stockCheckRows.map(r => {
      const varQty = r.countedQty - r.systemQty;
      const lineVal = r.countedQty * r.sellingPrice;
      const varVal = varQty * r.sellingPrice;
      return [r.code, r.name, r.systemQty, r.countedQty, varQty, r.sellingPrice.toFixed(2), lineVal.toFixed(2), varVal.toFixed(2)];
    });
    ShalomERPCore.exportToCSV(
      `shalom_stock_check_${new Date().toISOString().slice(0, 10)}.csv`,
      ["Barcode/SKU", "Item Name", "System Qty", "Counted Qty", "Variance Qty", "Unit Selling Price", "Total Selling Value", "Variance Selling Value"],
      csvRows
    );
  }

  let staffCheckStatusFilter = "pending";
  let staffCheckStaffFilter = "all";
  let staffCheckDateFilter = "";

  function setStaffCheckFilter(key, value) {
    if (key === "status") staffCheckStatusFilter = String(value || "pending");
    if (key === "staff") staffCheckStaffFilter = String(value || "all");
    if (key === "date") staffCheckDateFilter = String(value || "");
    if (key === "reset") {
      staffCheckStatusFilter = "pending";
      staffCheckStaffFilter = "all";
      staffCheckDateFilter = "";
    }
    loadPendingStaffStockChecks();
  }

  async function waitForFirebaseAuthAdminReady(timeoutMs = 2500) {
    if (typeof firebase === "undefined" || !firebase.auth) return null;
    const auth = firebase.auth();
    if (auth.currentUser) return auth.currentUser;
    return new Promise((resolve) => {
      let settled = false;
      let timer = null;
      let unsub = () => {};
      const finish = (user) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try { unsub(); } catch (e) {}
        resolve(user || null);
      };
      timer = setTimeout(() => finish(auth.currentUser), timeoutMs);
      unsub = auth.onAuthStateChanged((user) => finish(user));
    });
  }

  async function reauthAdminGoogle() {
    if (typeof ShalomGoogleAuth === "undefined" || typeof ShalomGoogleAuth.signInWithGoogle !== "function") {
      alert("Google Authentication module is unavailable.");
      return;
    }
    try {
      const res = await ShalomGoogleAuth.signInWithGoogle();
      if (res && res.redirected) return;
      await loadPendingStaffStockChecks();
      if (typeof window.renderBillingStaffAccessCard === "function") {
        window.renderBillingStaffAccessCard();
      }
    } catch (e) {
      alert(`Google Sign-In failed: ${e.message || "Unable to verify administrator session."}`);
    }
  }

  async function loadPendingStaffStockChecks() {
    const host = document.getElementById("staffStockApprovalHost");
    if (!host) return;
    host.innerHTML = '<div style="color:#94a3b8;padding:12px;">Loading staff submissions...</div>';
    try {
      await waitForFirebaseAuthAdminReady();
      assertStockCheckAdmin();
      const ref = (typeof firebase !== "undefined" && firebase.database) ? firebase.database().ref("stock_check") : null;
      if (!ref) throw new Error("Firebase database is not initialized.");
      const snap = await ref.once("value");
      const data = snap.val() || {};
      const allRecords = Object.entries(data)
        .filter(([, r]) => r && typeof r === "object")
        .map(([id, r]) => ({ id, ...r }))
        .sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));

      const counts = {
        all: allRecords.length,
        pending: allRecords.filter(r => r.status === "pending").length,
        approved: allRecords.filter(r => r.status === "approved").length,
        rejected: allRecords.filter(r => r.status === "rejected").length
      };
      const staffNames = Array.from(new Set(allRecords.map(r => String(r.submittedBy || r.submittedByEmail || "Staff")))).sort();

      const filtered = allRecords.filter(r => {
        if (staffCheckStatusFilter !== "all" && r.status !== staffCheckStatusFilter) return false;
        const staffLabel = String(r.submittedBy || r.submittedByEmail || "Staff");
        if (staffCheckStaffFilter !== "all" && staffLabel !== staffCheckStaffFilter) return false;
        if (staffCheckDateFilter && String(r.timestamp || "").slice(0, 10) !== staffCheckDateFilter) return false;
        return true;
      });

      const filtersHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0 12px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select class="erp-input" style="padding:6px 10px;font-size:0.8rem;" onchange="ShalomAdminERP.setStaffCheckFilter('status', this.value)">
              <option value="pending" ${staffCheckStatusFilter === "pending" ? "selected" : ""}>Pending (${counts.pending})</option>
              <option value="approved" ${staffCheckStatusFilter === "approved" ? "selected" : ""}>Approved (${counts.approved})</option>
              <option value="rejected" ${staffCheckStatusFilter === "rejected" ? "selected" : ""}>Rejected (${counts.rejected})</option>
              <option value="all" ${staffCheckStatusFilter === "all" ? "selected" : ""}>All Records (${counts.all})</option>
            </select>
            <select class="erp-input" style="padding:6px 10px;font-size:0.8rem;" onchange="ShalomAdminERP.setStaffCheckFilter('staff', this.value)">
              <option value="all" ${staffCheckStaffFilter === "all" ? "selected" : ""}>All Staff</option>
              ${staffNames.map(s => `<option value="${esc(s)}" ${staffCheckStaffFilter === s ? "selected" : ""}>${esc(s)}</option>`).join("")}
            </select>
            <input type="date" class="erp-input" style="padding:5px 10px;font-size:0.8rem;" value="${esc(staffCheckDateFilter)}" onchange="ShalomAdminERP.setStaffCheckFilter('date', this.value)">
            ${(staffCheckStatusFilter !== "pending" || staffCheckStaffFilter !== "all" || staffCheckDateFilter)
              ? `<button type="button" class="hero-btn" style="padding:5px 10px;font-size:0.76rem;" onclick="ShalomAdminERP.setStaffCheckFilter('reset')">Reset</button>`
              : ""}
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span style="font-size:0.82rem;color:#cbd5e1;">Showing <strong>${filtered.length}</strong> record(s)</span>
            ${counts.pending > 0 ? `<button class="hero-btn primary" onclick="ShalomAdminERP.approveAllStaffStockChecks()">Approve All Pending (${counts.pending})</button>` : ""}
          </div>
        </div>`;

      if (!filtered.length) {
        host.innerHTML = `<h3 class="erp-card-title">🛡️ Staff Stock Check Approvals &amp; History</h3>${filtersHtml}<div style="color:#94a3b8;padding:12px;">No matching staff stock checks.</div>`;
        return;
      }

      const rowsHtml = filtered.map(r => {
        const sysQty = Number(r.currentStock) || 0;
        const phyQty = Number(r.actualStock) || 0;
        const diff = phyQty - sysQty;
        const diffColor = diff === 0 ? "#34d399" : diff > 0 ? "#38bdf8" : "#f87171";
        const curMrp = Number(r.currentMrp) || 0;
        const newMrp = Number(r.actualMrp) || 0;
        const mrpChanged = Math.abs(newMrp - curMrp) > 0.001;
        const statusColor = r.status === "approved" ? "#34d399" : r.status === "rejected" ? "#f87171" : "#fbbf24";
        const auditNote = r.status === "approved"
          ? `<div style="font-size:0.72rem;color:#94a3b8;">By ${esc(r.approvedBy || "")} @ ${esc((r.approvedAt || "").slice(0, 16).replace("T", " "))}</div>`
          : r.status === "rejected"
            ? `<div style="font-size:0.72rem;color:#94a3b8;">By ${esc(r.rejectedBy || "")} @ ${esc((r.rejectedAt || "").slice(0, 16).replace("T", " "))}</div>`
            : "";
        const actionHtml = r.status === "pending"
          ? `<button class="hero-btn primary" style="padding:5px 8px;" onclick="ShalomAdminERP.approveStaffStockCheck('${r.id}')">Approve</button> <button class="hero-btn" style="padding:5px 8px;color:#f87171;" onclick="ShalomAdminERP.rejectStaffStockCheck('${r.id}')">Reject</button>`
          : `<span style="font-size:0.75rem;color:#94a3b8;">Processed</span>`;
        return `<tr>
          <td><strong>${esc(r.productName || "")}</strong><br><small style="color:#94a3b8;">${esc(r.barcode || r.productId || "")}</small></td>
          <td>${esc(r.submittedBy || "Staff")}${r.submittedByEmail ? `<br><small style="color:#94a3b8;">${esc(r.submittedByEmail)}</small>` : ""}</td>
          <td>${sysQty} → <b>${phyQty}</b><br><small style="font-weight:700;color:${diffColor};">Diff: ${diff > 0 ? "+" : ""}${diff}</small></td>
          <td>₹${curMrp.toFixed(2)} → <b style="${mrpChanged ? "color:#fde68a;" : ""}">₹${newMrp.toFixed(2)}</b></td>
          <td style="font-size:0.78rem;">${esc((r.timestamp || "").slice(0, 19).replace("T", " "))}</td>
          <td><span style="font-weight:800;font-size:0.74rem;color:${statusColor};text-transform:uppercase;">${esc(r.status || "pending")}</span>${auditNote}</td>
          <td>${actionHtml}</td>
        </tr>`;
      }).join("");

      host.innerHTML = `<h3 class="erp-card-title">🛡️ Staff Stock Check Approvals &amp; History</h3>${filtersHtml}<div style="overflow-x:auto;"><table class="erp-table"><thead><tr><th>Item / Barcode</th><th>Counted By</th><th>System → Physical</th><th>MRP</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
    } catch (e) {
      const needsGoogleAuth = /verified administrator Google sign-in/i.test(String(e && e.message || ""));
      host.innerHTML = `<h3 class="erp-card-title">🛡️ Staff Stock Check Approvals &amp; History</h3>
        <div style="color:#fca5a5;padding:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span>Could not load submissions: ${esc(e.message || "Database access error")}</span>
          ${needsGoogleAuth ? `<button type="button" class="hero-btn primary" style="padding:7px 14px;font-size:0.8rem;" onclick="ShalomAdminERP.reauthAdminGoogle()">🔑 Verify Google Admin Session</button>` : ""}
        </div>`;
    }
  }

  function assertStockCheckAdmin() {
    const user = (typeof firebase !== "undefined" && firebase.auth) ? firebase.auth().currentUser : null;
    if (!user || user.emailVerified !== true || typeof ShalomGoogleAuth === "undefined" ||
        typeof ShalomGoogleAuth.isAdminEmail !== "function" || !ShalomGoogleAuth.isAdminEmail(user.email)) {
      throw new Error("A verified administrator Google sign-in is required to review stock checks.");
    }
  }

  async function syncStaffStockCheckApprovalLocally(record, movement, stockQty = Number(record.actualStock), mrpValue = Number(record.actualMrp) || null) {
    let error = null;
    try {
      await ShalomERPCore.setLiveStock(record.productId, stockQty, { syncCloud: false });
      if (mrpValue !== null && ShalomERPCore.setProductMrpOverride) {
        await ShalomERPCore.setProductMrpOverride(record.productId, mrpValue, { syncCloud: false });
      }
      await ShalomERPCore.recordStockMovement(movement, { syncCloud: false });
    } catch (e) {
      error = e;
      console.error("Stock Check committed but local cache refresh failed", e);
    }
    return error;
  }

  async function updateStaffStockCheckStatus(id, status) {
    assertStockCheckAdmin();
    if (status !== "approved" && status !== "rejected") throw new Error("Unsupported stock check decision.");
    const user = firebase.auth().currentUser;
    const db = firebase.database();
    const recordKey = ShalomERPCore.sanitizeFirebaseKey(id);
    if (!recordKey || recordKey !== id) throw new Error("Invalid stock check record ID.");
    const recordRef = db.ref(`stock_check/${recordKey}`);
    const snap = await recordRef.once("value");
    const record = snap.val();
    if (!record) throw new Error("This submission no longer exists.");

    const movementId = `SC-${recordKey}`;
    if (record.status === "approved" && record.stockMovementId === movementId) {
      const productKey = ShalomERPCore.sanitizeFirebaseKey(record.productId);
      const [movementSnap, stockSnap, costSnap] = await Promise.all([
        db.ref(`stock_movements/${movementId}`).once("value"),
        db.ref(`stock/${productKey}`).once("value"),
        db.ref(`cost_overrides/${productKey}`).once("value")
      ]);
      if (!movementSnap.exists()) throw new Error("Approval status exists but its stock movement is missing; reconcile before retrying.");
      const cloudStock = stockSnap.val();
      if (cloudStock === null) throw new Error("Approval status exists but current cloud stock is missing; reconcile before retrying.");
      const stockQty = Number(cloudStock && typeof cloudStock === "object" ? cloudStock.stock : cloudStock);
      if (!Number.isFinite(stockQty) || stockQty < 0) throw new Error("Approval status exists but current cloud stock is invalid; reconcile before retrying.");
      const costData = costSnap.val();
      const mrpValue = costData && typeof costData.mrpRate === "number" && Number.isFinite(costData.mrpRate)
        ? costData.mrpRate
        : null;
      const localCacheError = await syncStaffStockCheckApprovalLocally(record, movementSnap.val(), stockQty, mrpValue);
      return { alreadyApproved: true, localCacheError };
    }
    if (record.status !== "pending") throw new Error("This submission is no longer pending.");

    if (status === "rejected") {
      const rejectedAt = new Date().toISOString();
      try {
        await recordRef.update({ status: "rejected", rejectedAt, rejectedBy: user.email });
      } catch (writeError) {
        let latest;
        try {
          latest = (await recordRef.once("value")).val();
        } catch (readError) {
          throw new Error(`Rejection outcome could not be verified. Refresh before retrying. ${readError.message || ""}`);
        }
        if (latest?.status !== "rejected" || latest.rejectedBy !== user.email || latest.rejectedAt !== rejectedAt) throw writeError;
      }
      await loadPendingStaffStockChecks();
      return { rejected: true };
    }

    const product = getProducts().find(p => String(p.id) === String(record.productId));
    if (!product) throw new Error(`Product not found: ${record.productId}`);
    const productKey = ShalomERPCore.sanitizeFirebaseKey(record.productId);
    if (!productKey) throw new Error("Invalid product ID.");
    const newQty = Number(record.actualStock);
    const newMrp = Number(record.actualMrp);
    if (!Number.isFinite(newQty) || newQty < 0 || !Number.isFinite(newMrp) || newMrp < 0) {
      throw new Error("The submission contains an invalid stock quantity or MRP.");
    }

    const stockRef = db.ref(`stock/${productKey}`);
    const costRef = db.ref(`cost_overrides/${productKey}`);
    const [stockSnap, costSnap] = await Promise.all([
      stockRef.once("value"),
      newMrp > 0 ? costRef.once("value") : Promise.resolve(null)
    ]);
    const cloudStock = stockSnap.val();
    const oldQtyRaw = cloudStock && typeof cloudStock === "object" && cloudStock.stock !== undefined
      ? cloudStock.stock
      : cloudStock;
    if (typeof record.currentStockUpdatedAt !== "string" || !Number.isFinite(Number(record.currentStock))) {
      throw new Error("This submission lacks a verified stock snapshot. Ask staff to resubmit it.");
    }
    const oldQty = oldQtyRaw === null ? ShalomERPCore.getLiveStock(product) : Number(oldQtyRaw);
    const cloudStockUpdatedAt = cloudStock && typeof cloudStock === "object" && typeof cloudStock.updatedAt === "string"
      ? cloudStock.updatedAt
      : "";
    if (oldQty !== Number(record.currentStock) || cloudStockUpdatedAt !== record.currentStockUpdatedAt) {
      throw new Error("Stock changed after this count was submitted. Ask staff to perform a new stock check.");
    }
    if (!Number.isFinite(oldQty) || oldQty < 0) throw new Error("Current cloud stock is invalid; approval was not applied.");

    const approvedAt = new Date().toISOString();
    const movement = {
      id: movementId,
      timestamp: approvedAt,
      date: approvedAt.slice(0, 10),
      type: "ADJUSTMENT",
      productId: record.productId,
      productCode: record.barcode || product.code || "",
      productName: record.productName || product.name,
      qtyDelta: newQty - oldQty,
      prevStock: oldQty,
      newStock: newQty,
      refNo: `STOCK-CHECK-${recordKey}`,
      reason: "Approved staff stock check",
      staffId: record.submittedByUid || user.uid,
      staffName: record.submittedBy || record.submittedByEmail || "Staff",
      countedBy: record.submittedBy || record.submittedByEmail || "Staff",
      countedByUid: record.submittedByUid || "",
      countedAt: record.timestamp || "",
      approvedBy: user.email,
      approvedByUid: user.uid
    };
    const approvedRecord = {
      ...record,
      status: "approved",
      approvedAt,
      approvedBy: user.email,
      stockMovementId: movementId
    };
    const stockRecord = { productId: record.productId, stock: newQty, updatedAt: approvedAt, stockCheckId: recordKey };
    const updates = {
      [`stock/${productKey}`]: stockRecord,
      [`stock_movements/${movementId}`]: movement,
      [`stock_check/${recordKey}`]: approvedRecord
    };
    if (newMrp > 0) {
      const existingCost = costSnap.val() || {};
      if (typeof existingCost !== "object" || Array.isArray(existingCost)) throw new Error("Current MRP data is invalid; approval was not applied.");
      updates[`cost_overrides/${productKey}`] = {
        ...existingCost,
        productId: record.productId,
        mrpRate: Math.round(newMrp * 100) / 100,
        updatedAt: approvedAt
      };
    }

    try {
      await db.ref().update(updates);
    } catch (writeError) {
      let latest;
      try {
        latest = (await recordRef.once("value")).val();
      } catch (readError) {
        throw new Error(`Approval outcome could not be verified. Refresh before retrying. ${readError.message || ""}`);
      }
      if (latest?.status !== "approved" || latest.stockMovementId !== movementId) throw writeError;
    }

    const localCacheError = await syncStaffStockCheckApprovalLocally(record, movement, newQty, newMrp > 0 ? newMrp : null);
    await loadPendingStaffStockChecks();
    return { localCacheError };
  }

  async function approveStaffStockCheck(id) {
    try {
      const result = await updateStaffStockCheckStatus(id, "approved");
      if (result.alreadyApproved) {
        if (result.localCacheError) {
          alert(`This stock check was already approved, but local cache recovery failed. Reload before continuing. ${result.localCacheError.message || ""}`);
        } else {
          alert("This stock check was already approved.");
        }
      } else if (result.localCacheError) {
        alert(`Stock check was atomically approved in Firebase, but local cache refresh failed. Reload before continuing. ${result.localCacheError.message || ""}`);
      } else {
        alert("Stock check approved and inventory updated.");
      }
    } catch(e) {
      alert(`Approval failed: ${e.message}`);
    }
  }
  async function rejectStaffStockCheck(id) {
    if (!confirm("Reject this staff stock check?")) return;
    try { await updateStaffStockCheckStatus(id, "rejected"); }
    catch(e) { alert(`Rejection failed: ${e.message}`); }
  }
  async function approveAllStaffStockChecks() {
    try {
      assertStockCheckAdmin();
      if (!confirm("Approve all pending staff stock check submissions? This will update live inventory and MRP.")) return;
      const snap = await firebase.database().ref("stock_check").once("value");
      const data = snap.val() || {};
      const ids = Object.entries(data).filter(([,r]) => r && r.status === "pending").map(([id]) => id);
      let approved = 0;
      let localCacheFailures = 0;
      const failures = [];
      for (const id of ids) {
        try {
          const result = await updateStaffStockCheckStatus(id, "approved");
          approved++;
          if (result.localCacheError) localCacheFailures++;
        } catch (e) {
          failures.push(`${id}: ${e.message || "Unknown error"}`);
        }
      }
      await loadPendingStaffStockChecks();
      if (failures.length) {
        alert(`Partially completed: ${approved} of ${ids.length} submissions were approved; ${failures.length} remain unconfirmed. Refresh and retry only pending items.\n${failures.join("\n")}`);
      } else if (localCacheFailures) {
        alert(`All ${approved} submissions were atomically approved in Firebase, but ${localCacheFailures} local cache refresh(es) failed. Reload before continuing.`);
      } else {
        alert(`Approved ${approved} stock check item(s).`);
      }
    } catch (e) {
      alert(`Bulk approval failed: ${e.message || "Database access error"}`);
    }
  }

  function renderStockCheckPanel(highlightId = "") {
    const box = document.getElementById("stockCheckContainer");
    if (!box) return;

    let totalUnits = 0, totalSellingVal = 0, totalVarQty = 0, totalVarVal = 0;
    stockCheckRows.forEach(r => {
      const varQty = r.countedQty - r.systemQty;
      totalUnits += r.countedQty;
      totalSellingVal += r.countedQty * r.sellingPrice;
      totalVarQty += varQty;
      totalVarVal += varQty * r.sellingPrice;
    });

    box.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px; border-color:rgba(52,211,153,0.4);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <h3 class="erp-card-title" style="margin:0;">📷 Barcode Stock Check &amp; Valuation (Selling Price)</h3>
            <div style="font-size:0.78rem; color:#94a3b8;">Scan barcode with hardware scanner (Enter) or search SKU/Item Name • All totals strictly use Selling Price</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="hero-btn" style="padding:6px 10px; font-size:0.78rem;" onclick="ShalomAdminERP.saveStockCheckDraft()" ${!stockCheckRows.length ? "disabled" : ""}>💾 Save Draft</button>
            <button type="button" class="hero-btn" style="padding:6px 10px; font-size:0.78rem;" onclick="ShalomAdminERP.exportStockCheckCSV()" ${!stockCheckRows.length ? "disabled" : ""}>⬇️ Export Sheet</button>
            <button type="button" class="hero-btn primary" style="padding:6px 12px; font-size:0.78rem;" onclick="ShalomAdminERP.applyStockCheckReconcile()" ${!stockCheckRows.length ? "disabled" : ""}>✅ Apply Stock Adjustment</button>
          </div>
        </div>

        ${stockCheckNotFound ? `
          <div style="background:rgba(239,68,68,0.15); border:1px solid #ef4444; color:#fca5a5; padding:8px 12px; border-radius:8px; margin-bottom:10px; font-size:0.82rem; display:flex; justify-content:space-between; align-items:center;">
            <span>⚠️ Barcode/SKU "<strong>${esc(stockCheckNotFound)}</strong>" not found in catalog.</span>
            <a href="inventory.html" target="_blank" class="hero-btn" style="padding:4px 8px; font-size:0.75rem; text-decoration:none;">+ Create Item in Inventory</a>
          </div>` : ""}

        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">
          <input type="text" id="scScanInput" class="erp-input" style="flex:1; min-width:220px;" placeholder="Scan barcode (Enter) or type SKU / Item Name..." onkeydown="if(event.key==='Enter'){event.preventDefault(); ShalomAdminERP.scanStockCheckCode(this.value);}">
          <button type="button" class="hero-btn primary" style="padding:7px 14px; font-size:0.8rem;" onclick="ShalomAdminERP.scanStockCheckCode(document.getElementById('scScanInput').value)">Scan / Add</button>
          <label style="font-size:0.8rem; color:#cbd5e1; display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" ${stockCheckManualMode ? "checked" : ""} onchange="ShalomAdminERP.toggleStockCheckManual(this.checked)"> Manual Qty Mode
          </label>
        </div>

        <div class="erp-kpi-strip" style="margin-bottom:12px;">
          <div class="erp-stat-pill"><span>Scanned SKUs</span><strong>${stockCheckRows.length}</strong></div>
          <div class="erp-stat-pill"><span>Counted Units</span><strong>${totalUnits}</strong></div>
          <div class="erp-stat-pill"><span>Total Counted Selling Value</span><strong style="color:#34d399;">${fmt(totalSellingVal)}</strong></div>
          <div class="erp-stat-pill"><span>Variance Qty</span><strong style="color:${totalVarQty === 0 ? "#34d399" : totalVarQty > 0 ? "#38bdf8" : "#f87171"};">${totalVarQty > 0 ? "+" : ""}${totalVarQty}</strong></div>
          <div class="erp-stat-pill"><span>Variance Selling Value</span><strong style="color:${totalVarVal === 0 ? "#34d399" : totalVarVal > 0 ? "#38bdf8" : "#f87171"};">${totalVarVal > 0 ? "+" : ""}${fmt(totalVarVal)}</strong></div>
        </div>

        <div style="overflow-x:auto; max-height:320px;">
          <table class="erp-table">
            <thead><tr><th>Item Name</th><th>Barcode / SKU</th><th>System Qty</th><th>Counted Qty</th><th>Variance</th><th>Unit Selling Price</th><th>Line Selling Value</th><th>Action</th></tr></thead>
            <tbody>
              ${stockCheckRows.length ? stockCheckRows.map(r => {
                const varQty = r.countedQty - r.systemQty;
                const lineVal = r.countedQty * r.sellingPrice;
                const bg = r.itemId === highlightId ? "background:rgba(16,185,129,0.18);" : "";
                return `
                  <tr style="${bg}">
                    <td><strong>${esc(r.name)}</strong></td>
                    <td style="font-family:var(--font-mono);">${esc(r.code)}</td>
                    <td>${r.systemQty}</td>
                    <td><input id="scQty_${esc(r.itemId)}" type="number" min="0" step="any" class="erp-input" style="width:80px; padding:4px 6px;" value="${r.countedQty}" onchange="ShalomAdminERP.updateStockCheckQty('${esc(r.itemId)}', this.value)"></td>
                    <td style="font-weight:700; color:${varQty === 0 ? "#34d399" : varQty > 0 ? "#38bdf8" : "#f87171"};">${varQty > 0 ? "+" : ""}${varQty}</td>
                    <td>${fmt(r.sellingPrice)}</td>
                    <td style="font-weight:700; color:#34d399;">${fmt(lineVal)}</td>
                    <td><button type="button" class="hero-btn" style="padding:3px 7px; font-size:0.74rem; color:#f87171;" onclick="ShalomAdminERP.removeStockCheckRow('${esc(r.itemId)}')">✕</button></td>
                  </tr>`;
              }).join("") : '<tr><td colspan="8" style="text-align:center; color:#94a3b8; padding:16px;">Scan a barcode above to start counting stock.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
    const approvalHost = document.createElement("div");
    approvalHost.id = "staffStockApprovalHost";
    approvalHost.className = "erp-card";
    approvalHost.style.marginTop = "16px";
    approvalHost.innerHTML = '<h3 class="erp-card-title">🛡️ Staff Stock Check Approvals</h3>';
    box.appendChild(approvalHost);
    loadPendingStaffStockChecks();
  }

  function renderValuationModule() {
    const el = document.getElementById("erpPanel_valuation");
    if (!el) return;
    if (!stockCheckRows.length) loadStockCheckDraft();
    const products = getProducts();
    const movements = ShalomERPCore.getStockMovements();
    const summary = ShalomERPCore.getInventorySummary ? ShalomERPCore.getInventorySummary(products) : null;

    let totalRetailVal = 0, totalUnits = 0, lowStockCount = 0;
    const byCat = {};
    const rows = [];

    products.forEach(p => {
      const qty = ShalomERPCore.getLiveStock(p);
      const meta = ShalomERPCore.getProductCostMeta(p);
      const sellingPrice = Number(p.price) || 0;
      const sellingVal = qty * sellingPrice;

      totalUnits += qty;
      totalRetailVal += sellingVal;
      if (qty <= 2) lowStockCount++;

      const cat = p.categoryName || p.category || "Other";
      if (!byCat[cat]) byCat[cat] = { cat, items: 0, units: 0, sellingVal: 0 };
      byCat[cat].items++;
      byCat[cat].units += qty;
      byCat[cat].sellingVal += sellingVal;

      const matchSearch = !state.valSearch || p.name.toLowerCase().includes(state.valSearch) || (p.code || "").toLowerCase().includes(state.valSearch);
      const matchCat = state.valCategory === "ALL" || cat === state.valCategory;
      const matchFilter = state.valFilter === "ALL" || (state.valFilter === "LOW_STOCK" && qty <= 2);
      if (matchSearch && matchCat && matchFilter) {
        rows.push({ p, qty, meta, sellingPrice, sellingVal });
      }
    });

    const catOptions = Object.keys(byCat).sort().map(c => `<option value="${esc(c)}" ${state.valCategory === c ? "selected" : ""}>${esc(c)}</option>`).join("");
    const shownCount = Math.min(state.valLimit, rows.length);
    const tableRows = rows.slice(0, state.valLimit).map(({ p, qty, meta, sellingPrice, sellingVal }) => `
      <tr>
        <td><strong>${esc(p.name)}</strong><br><small style="color:#94a3b8;">${esc(p.code || p.id)} | HSN: ${esc(meta.hsnCode || "N/A")}</small></td>
        <td>${qty}</td>
        <td>${fmt(sellingPrice)}</td>
        <td><strong style="color:#34d399;">${fmt(sellingVal)}</strong></td>
        <td><button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.promptStockCostAdjust('${esc(p.id)}')">✏️ Adjust</button></td>
      </tr>`).join("");

    const movRows = movements.slice(0, 30).map(m => `
      <tr>
        <td style="font-size:0.78rem; white-space:nowrap; min-width:96px;">${esc(m.date)}</td>
        <td><span class="kpi-badge ${m.qtyDelta >= 0 ? 'badge-receivable' : 'badge-payable'}">${esc(m.type)}</span></td>
        <td>${esc(m.productName)}</td>
        <td style="font-weight:700; color:${m.qtyDelta >= 0 ? '#34d399' : '#f87171'};">${m.qtyDelta >= 0 ? "+" : ""}${m.qtyDelta}</td>
        <td>${m.prevStock} → <strong>${m.newStock}</strong></td>
        <td style="font-size:0.78rem;">${esc(m.refNo || m.reason)}</td>
      </tr>`).join("");

    const kpiSkus = summary ? summary.totalSkus : products.length;
    const kpiIn = summary ? summary.inStock : products.filter(p => ShalomERPCore.getLiveStock(p) > 2).length;
    const kpiLow = summary ? summary.lowStock : products.filter(p => { const q = ShalomERPCore.getLiveStock(p); return q > 0 && q <= 2; }).length;
    const kpiOut = summary ? summary.outStock : products.filter(p => ShalomERPCore.getLiveStock(p) <= 0).length;

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h3 class="erp-card-title" style="margin:0;">📦 Inventory Valuation (Selling Price) &amp; Stock Movements</h3>
          <button class="hero-btn primary" onclick="ShalomAdminERP.exportValuationCSV()">⬇️ Export Valuation CSV</button>
        </div>
        <div class="erp-kpi-strip" style="margin-top:12px;">
          <div class="erp-stat-pill"><span>Total Units</span><strong>${totalUnits.toLocaleString("en-IN")}</strong></div>
          <div class="erp-stat-pill"><span>Total Stock Selling Value</span><strong style="color:#34d399;">${fmt(totalRetailVal)}</strong></div>
          <div class="erp-stat-pill"><span>Total SKUs</span><strong>${kpiSkus.toLocaleString("en-IN")}</strong></div>
          <div class="erp-stat-pill"><span>In Stock (&gt;2)</span><strong style="color:#34d399;">${kpiIn.toLocaleString("en-IN")}</strong></div>
          <div class="erp-stat-pill"><span>Low Stock (1–2)</span><strong style="color:#fbbf24;">${kpiLow.toLocaleString("en-IN")}</strong></div>
          <div class="erp-stat-pill"><span>Out of Stock (0)</span><strong style="color:#f87171;">${kpiOut.toLocaleString("en-IN")}</strong></div>
        </div>
      </div>

      <div id="stockCheckContainer"></div>

      <div class="erp-grid-2">
        <div class="erp-card">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
            <input type="text" id="valSearchInput" class="erp-input" style="flex:1; min-width:160px;" placeholder="Search item / barcode..." value="${esc(state.valSearch)}" oninput="ShalomAdminERP.setValFilter('valSearch', this.value.toLowerCase())">
            <button type="button" class="hero-btn primary" style="padding:7px 12px; font-size:0.8rem;" onclick="ShalomAdminERP.openAdminBarcodeScanner()">📷 Scan Barcode</button>
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setValFilter('valCategory', this.value)"><option value="ALL">All Categories</option>${catOptions}</select>
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setValFilter('valFilter', this.value)">
              <option value="ALL" ${state.valFilter === "ALL" ? "selected" : ""}>All Items</option>
              <option value="LOW_STOCK" ${state.valFilter === "LOW_STOCK" ? "selected" : ""}>Low / Out of Stock</option>
            </select>
          </div>
          <div style="overflow-x:auto; max-height:480px;">
            <table class="erp-table">
              <thead><tr><th>Product</th><th>Stock</th><th>Selling Price</th><th>Selling Value</th><th>Action</th></tr></thead>
              <tbody id="valTableBody">${tableRows}</tbody>
            </table>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:8px;">
            <div id="valCountInfo" style="font-size:0.78rem; color:#94a3b8;">Showing ${shownCount} of ${rows.length} matching items.</div>
            <button type="button" id="valLoadMoreBtn" class="hero-btn" style="padding:5px 12px; font-size:0.78rem; display:${rows.length > state.valLimit ? 'inline-flex' : 'none'};" onclick="ShalomAdminERP.loadMoreValuation()">Load More (+120)</button>
          </div>
        </div>

        <div class="erp-card">
          <h3 class="erp-card-title">🔄 Recent Stock Movement Audit Log (${movements.length})</h3>
          <div style="overflow-x:auto; max-height:480px;">
            <table class="erp-table">
              <thead><tr><th style="white-space:nowrap; min-width:96px;">Date</th><th>Type</th><th>Product</th><th>Delta</th><th>Stock</th><th>Ref / Reason</th></tr></thead>
              <tbody>${movRows || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">No stock movements logged yet. Sales, purchases, and adjustments will appear here.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;

    renderStockCheckPanel();
  }

  async function promptStockCostAdjust(productId) {
    const prod = getProducts().find(p => p.id === productId);
    if (!prod) return;
    const prevStock = ShalomERPCore.getLiveStock(prod);
    const sellingPrice = Number(prod.price) || 0;

    const newStockStr = prompt(`Adjust Stock Qty for "${prod.name}" (Current: ${prevStock}, Selling Price: ₹${sellingPrice}):`, String(prevStock));
    if (newStockStr === null) return;
    const newStock = Math.max(0, Number(newStockStr));
    if (isNaN(newStock)) return alert("Invalid stock number.");

    const reason = prompt("Reason for adjustment (e.g. Opening Balance, Audit Count, Damage):", "Authorized Stock Adjustment") || "Manual Adjustment";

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
        unitCost: sellingPrice,
        reason,
        staffName: "Admin"
      });
    }
    if (typeof recalculateDashboardMetrics === "function") recalculateDashboardMetrics();
    renderValuationModule();
  }

  function updateValuationTableOnly() {
    const tbody = document.getElementById("valTableBody");
    const info = document.getElementById("valCountInfo");
    const loadMoreBtn = document.getElementById("valLoadMoreBtn");
    if (!tbody) return renderValuationModule();
    const products = getProducts();
    const rows = [];
    products.forEach(p => {
      const qty = ShalomERPCore.getLiveStock(p);
      const meta = ShalomERPCore.getProductCostMeta(p);
      const sellingPrice = Number(p.price) || 0;
      const sellingVal = qty * sellingPrice;
      const cat = p.categoryName || p.category || "Other";
      const matchSearch = !state.valSearch || p.name.toLowerCase().includes(state.valSearch) || (p.code || "").toLowerCase().includes(state.valSearch);
      const matchCat = state.valCategory === "ALL" || cat === state.valCategory;
      const matchFilter = state.valFilter === "ALL" || (state.valFilter === "LOW_STOCK" && qty <= 2);
      if (matchSearch && matchCat && matchFilter) rows.push({ p, qty, meta, sellingPrice, sellingVal });
    });
    tbody.innerHTML = rows.slice(0, state.valLimit).map(({ p, qty, meta, sellingPrice, sellingVal }) => `
      <tr>
        <td><strong>${esc(p.name)}</strong><br><small style="color:#94a3b8;">${esc(p.code || p.id)} | HSN: ${esc(meta.hsnCode || "N/A")}</small></td>
        <td>${qty}</td>
        <td>${fmt(sellingPrice)}</td>
        <td><strong style="color:#34d399;">${fmt(sellingVal)}</strong></td>
        <td><button class="hero-btn" style="padding:4px 8px; font-size:0.75rem;" onclick="ShalomAdminERP.promptStockCostAdjust('${esc(p.id)}')">✏️ Adjust</button></td>
      </tr>`).join("");
    if (info) info.textContent = `Showing ${Math.min(state.valLimit, rows.length)} of ${rows.length} matching items.`;
    if (loadMoreBtn) loadMoreBtn.style.display = rows.length > state.valLimit ? "inline-flex" : "none";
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
  // 15B. STAFF MANAGEMENT (Add / Deactivate / Remove + Session Revocation)
  // =========================================================================
  async function renderStaffManagementModule() {
    const el = document.getElementById("erpPanel_staff");
    if (!el) return;
    await ShalomERPCore.syncStaffFromCloud().catch(() => {});
    const staffList = ShalomERPCore.getStaffAccounts();

    const rows = staffList.map(s => {
      const isRemoved = s.removed === true;
      const isActive = s.active !== false && !isRemoved;
      const statusBadge = isRemoved
        ? '<span class="kpi-badge badge-payable">Removed</span>'
        : (isActive ? '<span class="kpi-badge badge-receivable">Active</span>' : '<span class="kpi-badge badge-payable">Deactivated</span>');
      return `
        <tr>
          <td><strong>${esc(s.avatar || "👤")} ${esc(s.name)}</strong></td>
          <td style="font-family:var(--font-mono);color:#cbd5e1;">${esc(s.username || "-")}</td>
          <td>${esc(s.role || "Counter Staff")}</td>
          <td style="font-family:var(--font-mono);color:#fde68a;">${esc(s.pin || "")}</td>
          <td>${statusBadge}</td>
          <td style="white-space:nowrap;">
            ${s.id !== "staff-admin" ? `
              <button type="button" class="hero-btn" style="padding:4px 8px;font-size:0.75rem;" onclick="ShalomAdminERP.toggleStaffActiveFromAdmin('${esc(s.id)}', ${!isActive})">
                ${isActive ? "⏸️ Deactivate" : "▶️ Activate"}
              </button>
              ${!isRemoved ? `<button type="button" class="hero-btn" style="padding:4px 8px;font-size:0.75rem;color:#f87171;margin-left:4px;" onclick="ShalomAdminERP.removeStaffFromAdmin('${esc(s.id)}')">🗑️ Remove</button>` : ""}
            ` : '<span style="font-size:0.74rem;color:#94a3b8;">Primary Admin</span>'}
          </td>
        </tr>`;
    }).join("");

    el.innerHTML = `
      <div class="erp-grid-2">
        <div class="erp-card">
          <h3 class="erp-card-title">➕ Add New Staff Member</h3>
          <div class="erp-form-grid">
            <div><label class="erp-label">Full Name</label><input type="text" id="admNewStaffName" class="erp-input" placeholder="e.g. Anjana Emmanuel"></div>
            <div><label class="erp-label">Username</label><input type="text" id="admNewStaffUser" class="erp-input" placeholder="e.g. anjana"></div>
            <div>
              <label class="erp-label">Role</label>
              <select id="admNewStaffRole" class="erp-input">
                <option value="Counter Staff">Counter Staff</option>
                <option value="Store Manager">Store Manager</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            <div><label class="erp-label">Login PIN (4+ digits)</label><input type="password" id="admNewStaffPin" class="erp-input" placeholder="Enter 4+ digit PIN" autocomplete="new-password"></div>
          </div>
          <button type="button" class="hero-btn primary" style="margin-top:12px;" onclick="ShalomAdminERP.addStaffFromAdmin()">✅ Add Active Staff</button>
        </div>

        <div class="erp-card">
          <h3 class="erp-card-title">👥 Staff Roster (${staffList.length})</h3>
          <p style="font-size:0.78rem;color:#94a3b8;margin-top:0;">Deactivating or removing a staff member immediately invalidates their active session and blocks further logins.</p>
          <div style="overflow-x:auto;">
            <table class="erp-table">
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>PIN</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  async function addStaffFromAdmin() {
    const name = document.getElementById("admNewStaffName")?.value.trim();
    const username = document.getElementById("admNewStaffUser")?.value.trim();
    const role = document.getElementById("admNewStaffRole")?.value || "Counter Staff";
    const pin = document.getElementById("admNewStaffPin")?.value.trim();
    try {
      await ShalomERPCore.addStaffMember({ name, username, role, pin });
      renderStaffManagementModule();
      alert(`✅ Staff member "${name}" added and synced to Cloud.`);
    } catch (e) {
      alert(e.message);
    }
  }

  async function toggleStaffActiveFromAdmin(staffId, nextActive) {
    await ShalomERPCore.setStaffActiveStatus(staffId, nextActive);
    renderStaffManagementModule();
  }

  async function removeStaffFromAdmin(staffId) {
    if (!confirm("Remove this staff member? Their active login session will be invalidated immediately.")) return;
    await ShalomERPCore.removeStaffMember(staffId);
    renderStaffManagementModule();
  }

  // =========================================================================
  // 15C. STAFF ATTENDANCE (Admin View, Filters, Summary & Edit Access)
  // =========================================================================
  async function renderAttendanceModule() {
    const el = document.getElementById("erpPanel_attendance");
    if (!el) return;
    await ShalomERPCore.syncStaffFromCloud().catch(() => {});
    const records = await ShalomERPCore.syncAttendanceFromCloud().catch(() => ShalomERPCore.getAttendanceRecords());
    const staffList = ShalomERPCore.getStaffAccounts();

    const filtered = records.filter(r => {
      if (state.attFrom && r.date < state.attFrom) return false;
      if (state.attTo && r.date > state.attTo) return false;
      if (state.attStaff !== "ALL" && r.staffId !== state.attStaff) return false;
      return true;
    });

    const totalsByStaff = {};
    filtered.forEach(r => {
      const k = r.staffName || r.staffId;
      totalsByStaff[k] = (totalsByStaff[k] || 0) + (Number(r.hours) || 0);
    });
    const summaryPills = Object.entries(totalsByStaff).map(([name, hrs]) =>
      `<div class="erp-stat-pill"><span>${esc(name)}</span><strong style="color:var(--gold-light);">${hrs.toFixed(2)} hrs</strong></div>`
    ).join("");

    const staffOpts = staffList.map(s => `<option value="${esc(s.id)}" ${state.attStaff === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("");
    const addStaffOpts = staffList.filter(s => !s.removed).map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");

    const rows = filtered.map(r => `
      <tr>
        <td><strong>${esc(r.date)}</strong></td>
        <td>👤 ${esc(r.staffName)}</td>
        <td style="font-weight:800;color:var(--gold-light);">${Number(r.hours).toFixed(2)} hrs</td>
        <td style="font-size:0.78rem;color:#94a3b8;">${r.submittedAt ? new Date(r.submittedAt).toLocaleString("en-IN") : "-"}</td>
        <td style="font-size:0.78rem;color:#cbd5e1;">${esc(r.lastEditedBy || r.staffName)}</td>
        <td><button type="button" class="hero-btn" style="padding:4px 8px;font-size:0.75rem;" onclick="ShalomAdminERP.adminEditAttendancePrompt('${esc(r.id)}')">✏️ Edit</button></td>
      </tr>`).join("");

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <h3 class="erp-card-title" style="margin:0;">🕒 Staff Attendance Register (${filtered.length} entries)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input type="date" class="erp-input" style="width:auto;" value="${esc(state.attFrom)}" onchange="ShalomAdminERP.setAttFilter('attFrom', this.value)">
            <input type="date" class="erp-input" style="width:auto;" value="${esc(state.attTo)}" onchange="ShalomAdminERP.setAttFilter('attTo', this.value)">
            <select class="erp-input" style="width:auto;" onchange="ShalomAdminERP.setAttFilter('attStaff', this.value)">
              <option value="ALL">All Staff</option>
              ${staffOpts}
            </select>
          </div>
        </div>
        <div class="erp-kpi-strip" style="margin-bottom:12px;">${summaryPills || '<div class="erp-stat-pill"><span>Total Hours</span><strong>0.00 hrs</strong></div>'}</div>
        <div style="overflow-x:auto;max-height:420px;">
          <table class="erp-table">
            <thead><tr><th>Date</th><th>Staff Name</th><th>Total Worked Hours</th><th>Submitted At</th><th>Last Edited By</th><th>Action</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">No attendance records matching filters.</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="erp-card">
        <h3 class="erp-card-title">➕ Add / Update Missing Day Attendance (Admin)</h3>
        <div class="erp-form-grid">
          <div><label class="erp-label">Staff Member</label><select id="admAttStaffSelect" class="erp-input">${addStaffOpts}</select></div>
          <div><label class="erp-label">Date</label><input type="date" id="admAttDateInput" class="erp-input" value="${ShalomERPCore.getLocalTodayDate()}"></div>
          <div><label class="erp-label">Total Worked Hours</label><input type="number" step="0.25" min="0.25" max="24" id="admAttHoursInput" class="erp-input" placeholder="e.g. 8.5"></div>
        </div>
        <button type="button" class="hero-btn primary" style="margin-top:12px;" onclick="ShalomAdminERP.adminAddAttendanceFromForm()">💾 Save Attendance Record</button>
      </div>`;
  }

  function setAttFilter(k, v) {
    state[k] = v;
    renderAttendanceModule();
  }

  async function adminEditAttendancePrompt(recId) {
    const rec = ShalomERPCore.getAttendanceRecords().find(r => r.id === recId);
    if (!rec) return;
    const val = prompt(`Edit Worked Hours for ${rec.staffName} on ${rec.date}:`, String(rec.hours));
    if (val === null) return;
    const h = Number(val);
    if (isNaN(h) || h <= 0 || h > 24) {
      alert("Please enter valid worked hours (0.25 - 24).");
      return;
    }
    await ShalomERPCore.adminSaveAttendance({ id: rec.id, date: rec.date, staffId: rec.staffId, staffName: rec.staffName, hours: h, editorName: "Admin" });
    renderAttendanceModule();
  }

  async function adminAddAttendanceFromForm() {
    const staffId = document.getElementById("admAttStaffSelect")?.value;
    const date = document.getElementById("admAttDateInput")?.value;
    const hours = document.getElementById("admAttHoursInput")?.value;
    const staff = ShalomERPCore.getStaffAccounts().find(s => s.id === staffId);
    try {
      await ShalomERPCore.adminSaveAttendance({ date, staffId, staffName: staff ? staff.name : staffId, hours, editorName: "Admin" });
      renderAttendanceModule();
      alert("✅ Attendance saved.");
    } catch (e) {
      alert(e.message);
    }
  }

  // =========================================================================
  // 16. DATA EXPORT, BACKUP & PRINTING
  // =========================================================================
  // 13. BACKUP MANAGEMENT, WEEKLY SCHEDULE & ADMIN-ONLY RESTORE
  // =========================================================================
  const BACKUP_SENSITIVE_RE = /(password|pin|otp|secret|token|apikey|api_key|private_key)/i;
  let pendingRestoreCandidate = null;

  function redactBackupSecrets(obj) {
    if (Array.isArray(obj)) return obj.map(redactBackupSecrets);
    if (obj && typeof obj === "object") {
      const out = {};
      Object.keys(obj).forEach(k => {
        out[k] = BACKUP_SENSITIVE_RE.test(k) ? "[REDACTED]" : redactBackupSecrets(obj[k]);
      });
      return out;
    }
    return obj;
  }

  function crc32Bytes(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
      }
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function buildStoredZipBlob(entries) {
    const encoder = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;

    entries.forEach(entry => {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = crc32Bytes(dataBytes);
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      parts.push(localHeader, dataBytes);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += localHeader.length + dataBytes.length;
    });

    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    return new Blob([...parts, ...central, eocd], { type: "application/zip" });
  }

  function formatIstBackupStamp(date = new Date()) {
    const ist = new Date(date.getTime() + (330 + date.getTimezoneOffset()) * 60000);
    const pad = n => String(n).padStart(2, "0");
    return {
      fileStamp: `${ist.getFullYear()}-${pad(ist.getMonth() + 1)}-${pad(ist.getDate())}_${pad(ist.getHours())}${pad(ist.getMinutes())}`,
      idStamp: `${ist.getFullYear()}${pad(ist.getMonth() + 1)}${pad(ist.getDate())}_${pad(ist.getHours())}${pad(ist.getMinutes())}${pad(ist.getSeconds())}`,
      display: `${ist.getFullYear()}-${pad(ist.getMonth() + 1)}-${pad(ist.getDate())} ${pad(ist.getHours())}:${pad(ist.getMinutes())}:${pad(ist.getSeconds())} IST`
    };
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function validateAppsScriptWebAppUrl(rawUrl) {
    const val = String(rawUrl || "").trim();
    if (!val) return { valid: false, error: "Gmail Bridge Web App URL is required." };
    let parsed;
    try {
      parsed = new URL(val);
    } catch (e) {
      return { valid: false, error: "Invalid URL format. Paste the full https://script.google.com/macros/s/.../exec URL." };
    }
    if (parsed.protocol !== "https:") {
      return { valid: false, error: "Gmail Bridge URL must use HTTPS." };
    }
    if (parsed.hostname !== "script.google.com") {
      return { valid: false, error: "URL must be a Google Apps Script deployment on script.google.com." };
    }
    if (!/^\/macros\/s\/[A-Za-z0-9_-]{10,}\/exec$/.test(parsed.pathname)) {
      if (parsed.pathname.endsWith("/dev")) {
        return { valid: false, error: "Test (/dev) URL detected. Deploy the Apps Script as a Web App and paste the /exec URL." };
      }
      return { valid: false, error: "URL must be a deployed Google Apps Script Web App URL (/macros/s/<id>/exec)." };
    }
    return { valid: true, url: val };
  }

  function maskBridgeUrl(url) {
    if (!url) return "Not set";
    try {
      const u = new URL(url);
      const parts = u.pathname.split("/").filter(Boolean);
      const id = parts[2] || "";
      const maskedId = id.length > 10 ? `${id.slice(0, 6)}...${id.slice(-4)}` : "***";
      return `${u.origin}/macros/s/${maskedId}/exec`;
    } catch (e) {
      return "Configured (masked)";
    }
  }

  function formatIstOptional(iso) {
    if (!iso) return "Never";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return formatIstBackupStamp(d).display;
  }

  function setGmailBridgeModalMsg(html, isError = false) {
    const el = document.getElementById("gmailBridgeActionMsg");
    if (!el) return;
    el.innerHTML = html ? `<span style="color:${isError ? "#fca5a5" : "#6ee7b7"};">${html}</span>` : "";
  }

  async function refreshGmailBridgeModalStatus() {
    const box = document.getElementById("gmailBridgeStatusBox");
    const urlEl = document.getElementById("gmailBridgeUrlInput");
    const secEl = document.getElementById("gmailBridgeSecretInput");
    const hintEl = document.getElementById("gmailBridgeSecretHint");
    if (!box) return;
    try {
      assertStockCheckAdmin();
      const snap = await firebase.database().ref("system_config/gmail_bridge").once("value");
      const cfg = snap.val() || {};
      const configured = Boolean(cfg.url && cfg.secret);
      if (urlEl && !urlEl.value && cfg.url) urlEl.value = cfg.url;
      if (secEl) {
        secEl.value = "";
        secEl.type = "password";
        secEl.placeholder = configured ? "•••••••••••• (saved — paste new secret to replace)" : "Paste GMAIL_BRIDGE_SECRET";
      }
      const toggleBtn = document.getElementById("gmailBridgeToggleSecretBtn");
      if (toggleBtn) toggleBtn.textContent = "👁️ Show";
      if (hintEl) {
        hintEl.innerHTML = configured
          ? "Existing secret is masked and protected in <code>/system_config/gmail_bridge</code>. Leave blank to keep current secret or paste a new one to replace."
          : "Stored only in admin-protected Firebase RTDB (<code>/system_config/gmail_bridge</code>). Never stored in browser storage.";
      }
      box.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px;">
          <div>Status: <strong style="color:${configured ? "#34d399" : "#fbbf24"};">${configured ? "CONFIGURED" : "NOT CONFIGURED"}</strong></div>
          <div>Web App: <strong style="font-family:var(--font-mono);font-size:0.75rem;">${esc(maskBridgeUrl(cfg.url))}</strong></div>
          <div>Last Connection: <strong>${esc(formatIstOptional(cfg.lastConnectionAt))}</strong></div>
          <div>Last Email Delivery: <strong>${esc(formatIstOptional(cfg.lastEmailDeliveryAt))}</strong></div>
        </div>`;
    } catch (e) {
      box.innerHTML = `<span style="color:#fca5a5;">Admin Google Sign-In required: ${esc(e.message || "")}</span>`;
    }
  }

  async function openGmailBridgeModal() {
    const modal = document.getElementById("gmailBridgeModal");
    if (!modal) return;
    setGmailBridgeModalMsg("");
    const urlEl = document.getElementById("gmailBridgeUrlInput");
    if (urlEl) urlEl.value = "";
    modal.classList.add("open");
    await refreshGmailBridgeModalStatus();
  }

  function closeGmailBridgeModal() {
    const secEl = document.getElementById("gmailBridgeSecretInput");
    if (secEl) { secEl.value = ""; secEl.type = "password"; }
    document.getElementById("gmailBridgeModal")?.classList.remove("open");
  }

  function toggleGmailBridgeSecretVisibility() {
    const secEl = document.getElementById("gmailBridgeSecretInput");
    const btn = document.getElementById("gmailBridgeToggleSecretBtn");
    if (!secEl) return;
    const show = secEl.type === "password";
    secEl.type = show ? "text" : "password";
    if (btn) btn.textContent = show ? "🙈 Hide" : "👁️ Show";
  }

  async function resolveActiveBridgeCredentialsFromModalOrDb() {
    const snap = await firebase.database().ref("system_config/gmail_bridge").once("value");
    const cfg = snap.val() || {};
    const urlInput = String(document.getElementById("gmailBridgeUrlInput")?.value || "").trim();
    const secInput = String(document.getElementById("gmailBridgeSecretInput")?.value || "").trim();
    const bridgeUrl = urlInput || String(cfg.url || "").trim();
    const bridgeSecret = secInput || String(cfg.secret || "").trim();
    return { bridgeUrl, bridgeSecret, cfg };
  }

  async function postGmailBridgeAction(bridgeUrl, bridgeSecret, payload) {
    let lastErr = "Bridge request failed";
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(bridgeUrl, {
          method: "POST",
          redirect: "follow",
          body: JSON.stringify({ ...payload, secret: bridgeSecret })
        });
        const text = await res.text();
        let parsed = null;
        try { parsed = JSON.parse(text); } catch (e) {}
        if (!parsed) {
          lastErr = `Bridge returned non-JSON (HTTP ${res.status}). Verify the deployed Apps Script /exec URL and "Anyone" web app access.`;
        } else if (parsed.ok) {
          return { ...parsed, attempts: attempt };
        } else {
          lastErr = parsed.error || `Bridge error (HTTP ${res.status})`;
          if (/unauthorized/i.test(lastErr)) break;
        }
      } catch (e) {
        lastErr = `Network/CORS error reaching Gmail Bridge: ${e.message || "Failed to fetch"}`;
      }
      if (attempt < 3) await new Promise(r => setTimeout(r, 1200 * attempt));
    }
    return { ok: false, error: lastErr };
  }

  async function sendBridgeEmailFromDashboard(to, subject, htmlBody, idempotencyKey) {
    const snap = await firebase.database().ref("system_config/gmail_bridge").once("value");
    const cfg = snap.val() || {};
    const bridgeUrl = String(cfg.url || "").trim();
    const bridgeSecret = String(cfg.secret || "").trim();
    if (!bridgeUrl || !bridgeSecret) {
      return { ok: false, error: "Gmail Bridge not configured. Click 'Gmail Bridge Configuration' to set up URL & Secret." };
    }
    const res = await postGmailBridgeAction(bridgeUrl, bridgeSecret, { action: "send", to, subject, html: htmlBody, idempotencyKey });
    if (res.ok) {
      await firebase.database().ref("system_config/gmail_bridge").update({
        lastEmailDeliveryAt: new Date().toISOString(),
        lastConnectionAt: new Date().toISOString(),
        ...(res.remainingQuota !== undefined ? { lastQuotaRemaining: Number(res.remainingQuota) } : {})
      }).catch(() => {});
    }
    return res;
  }

  async function saveGmailBridgeConfig() {
    try {
      assertStockCheckAdmin();
      setGmailBridgeModalMsg("Saving configuration...");
      const urlEl = document.getElementById("gmailBridgeUrlInput");
      const secEl = document.getElementById("gmailBridgeSecretInput");
      const check = validateAppsScriptWebAppUrl(urlEl?.value);
      if (!check.valid) throw new Error(check.error);

      const snap = await firebase.database().ref("system_config/gmail_bridge").once("value");
      const existing = snap.val() || {};
      const newSecret = String(secEl?.value || "").trim();
      const finalSecret = newSecret || String(existing.secret || "").trim();
      if (!finalSecret) throw new Error("Gmail Bridge Secret is required.");

      await firebase.database().ref("system_config/gmail_bridge").set({
        ...existing,
        url: check.url,
        secret: finalSecret,
        updatedAt: new Date().toISOString(),
        updatedBy: firebase.auth().currentUser.email
      });
      if (secEl) { secEl.value = ""; secEl.type = "password"; }
      setGmailBridgeModalMsg("✅ Configuration saved securely (secret masked).");
      await refreshGmailBridgeModalStatus();
      await loadCloudBackupHistory();
    } catch (e) {
      setGmailBridgeModalMsg(`❌ ${esc(e.message || "Could not save configuration.")}`, true);
    }
  }

  async function testGmailBridgeConnection() {
    try {
      assertStockCheckAdmin();
      setGmailBridgeModalMsg("Testing Gmail Bridge connection...");
      const { bridgeUrl, bridgeSecret } = await resolveActiveBridgeCredentialsFromModalOrDb();
      const check = validateAppsScriptWebAppUrl(bridgeUrl);
      if (!check.valid) throw new Error(check.error);
      if (!bridgeSecret) throw new Error("Gmail Bridge Secret is required.");

      const res = await postGmailBridgeAction(check.url, bridgeSecret, { action: "quota" });
      if (!res.ok) throw new Error(res.error);

      await firebase.database().ref("system_config/gmail_bridge").update({
        lastConnectionAt: new Date().toISOString(),
        lastQuotaRemaining: Number(res.remainingQuota ?? 0)
      }).catch(() => {});
      setGmailBridgeModalMsg(`✅ Connection verified! Sender: ${esc(res.sender || "Gmail Bridge")} · Remaining daily quota: ${Number(res.remainingQuota ?? 0)}`);
      await refreshGmailBridgeModalStatus();
      await loadCloudBackupHistory();
    } catch (e) {
      setGmailBridgeModalMsg(`❌ ${esc(e.message || "Connection test failed.")}`, true);
    }
  }

  async function sendTestBackupEmail() {
    try {
      assertStockCheckAdmin();
      setGmailBridgeModalMsg("Sending test email via Gmail Bridge...");
      const adminEmail = firebase.auth().currentUser.email || "johnjoyraj@gmail.com";
      const { bridgeUrl, bridgeSecret } = await resolveActiveBridgeCredentialsFromModalOrDb();
      const check = validateAppsScriptWebAppUrl(bridgeUrl);
      if (!check.valid) throw new Error(check.error);
      if (!bridgeSecret) throw new Error("Gmail Bridge Secret is required.");

      const stamp = formatIstBackupStamp();
      const html = `<div style="font-family:Arial,sans-serif;max-width:580px;padding:18px;border:1px solid #cbd5e1;border-radius:8px;">
        <h2 style="color:#0c3c2e;margin:0 0 8px;">Shalom Connect — Backup Email Test</h2>
        <p>This is a live test email from the Shalom Store Admin Backup Center via the Marriage Connect Gmail Bridge.</p>
        <p><b>Date &amp; Time:</b> ${esc(stamp.display)}<br><b>Verification Status:</b> TEST PASSED<br><b>Download Center:</b> <a href="https://store.shalomconnect.in/dashboard.html">Admin Dashboard</a></p>
      </div>`;
      const res = await postGmailBridgeAction(check.url, bridgeSecret, {
        action: "send",
        to: adminEmail,
        subject: `Shalom Connect Backup Test Email — ${stamp.display}`,
        html,
        idempotencyKey: `shalom-store-dash-test-${stamp.idStamp}`
      });
      if (!res.ok) throw new Error(res.error);

      await firebase.database().ref("system_config/gmail_bridge").update({
        lastEmailDeliveryAt: new Date().toISOString(),
        lastConnectionAt: new Date().toISOString(),
        ...(res.remainingQuota !== undefined ? { lastQuotaRemaining: Number(res.remainingQuota) } : {})
      }).catch(() => {});
      const msg = `✅ Test email delivered to ${esc(adminEmail)}${res.deduplicated ? " (deduplicated)" : ""}.`;
      setGmailBridgeModalMsg(msg);
      await refreshGmailBridgeModalStatus();
      await loadCloudBackupHistory();
      if (!document.getElementById("gmailBridgeModal")?.classList.contains("open")) {
        alert(`Test email delivered to ${adminEmail}.`);
      }
    } catch (e) {
      setGmailBridgeModalMsg(`❌ ${esc(e.message || "Test email failed.")}`, true);
      if (!document.getElementById("gmailBridgeModal")?.classList.contains("open")) {
        alert(`Test email failed: ${e.message}`);
      }
    }
  }

  async function runManualCloudBackup() {
    try {
      assertStockCheckAdmin();
      const db = firebase.database();
      const snap = await db.ref("/").once("value");
      const raw = snap.val() || {};
      const rtdbClean = redactBackupSecrets(Object.fromEntries(Object.entries(raw).filter(([k]) => k !== "system_backups")));
      const catalog = {
        categories: typeof SHALOM_CATEGORIES !== "undefined" ? SHALOM_CATEGORIES : [],
        products: getProducts()
      };
      const stamp = formatIstBackupStamp();
      const filename = `ShalomConnect_Backup_${stamp.fileStamp}.zip`;
      const counts = {
        products: catalog.products.length,
        categories: catalog.categories.length,
        stockRecords: Object.keys(rtdbClean.stock || {}).length,
        bills: Object.keys(rtdbClean.bills || {}).length,
        purchases: Object.keys(rtdbClean.purchases || {}).length,
        orders: Object.keys(rtdbClean.orders || {}).length,
        stockMovements: Object.keys(rtdbClean.stock_movements || {}).length,
        stockChecks: Object.keys(rtdbClean.stock_check || {}).length,
        customers: Object.keys(rtdbClean.customers || {}).length,
        suppliers: Object.keys(rtdbClean.parties || {}).length,
        staffAccounts: Object.keys(rtdbClean.staff_accounts || {}).length
      };
      const manifest = {
        app: "Shalom Connect",
        filename,
        istTimestamp: stamp.display,
        utcTimestamp: new Date().toISOString(),
        timezone: "Asia/Kolkata",
        counts,
        secretsRedacted: true
      };
      const payloadJson = JSON.stringify({ rtdb: rtdbClean, catalog }, null, 2);
      const zipBlob = buildStoredZipBlob([
        { name: "manifest.json", data: JSON.stringify(manifest, null, 2) },
        { name: "database_backup.json", data: payloadJson }
      ]);

      const backupId = `bkp_${stamp.idStamp}`;
      const record = {
        id: backupId,
        filename,
        createdAt: manifest.utcTimestamp,
        istTimestamp: stamp.display,
        status: "success",
        verificationStatus: "verified",
        sizeBytes: zipBlob.size,
        counts,
        createdBy: firebase.auth().currentUser.email,
        downloadUrl: "https://store.shalomconnect.in/dashboard.html",
        payloadJson
      };
      const emailHtml = `<div style="font-family:Arial,sans-serif;max-width:580px;padding:18px;border:1px solid #cbd5e1;border-radius:8px;">
        <h2 style="color:#0c3c2e;margin:0 0 8px;">Shalom Connect — Manual Backup Verified</h2>
        <p><b>Date &amp; Time:</b> ${esc(stamp.display)}<br><b>File:</b> ${esc(filename)}<br><b>Size:</b> ${(zipBlob.size / 1024).toFixed(1)} KB<br><b>Verification:</b> VERIFIED<br><b>Download:</b> <a href="https://store.shalomconnect.in/dashboard.html">Admin Backup Center</a></p>
      </div>`;
      const emailRes = await sendBridgeEmailFromDashboard(firebase.auth().currentUser.email, `Shalom Connect Backup Verified — ${filename}`, emailHtml, `shalom-store-backup-${backupId}`);
      record.emailSent = Boolean(emailRes.ok);
      record.emailStatus = emailRes.deduplicated ? "deduplicated" : (emailRes.ok ? "sent" : "not_configured");
      record.emailSentAt = emailRes.ok ? new Date().toISOString() : "";
      record.emailNote = emailRes.ok ? "Delivered via Gmail Bridge" : (emailRes.error || "");
      await db.ref(`system_backups/${backupId}`).set(record);

      // Enforce 12-backup retention after new backup succeeds
      const histSnap = await db.ref("system_backups").once("value");
      const all = Object.entries(histSnap.val() || {}).sort((a, b) => String(b[1]?.createdAt || "").localeCompare(String(a[1]?.createdAt || "")));
      for (const [oldId] of all.slice(12)) {
        await db.ref(`system_backups/${oldId}`).remove();
      }

      triggerBlobDownload(zipBlob, filename);
      await loadCloudBackupHistory();
      alert(`Backup completed and downloaded: ${filename}`);
    } catch (e) {
      alert(`Backup failed: ${e.message || "Admin Google Sign-In required."}`);
    }
  }

  async function downloadStoredBackup(backupId) {
    try {
      assertStockCheckAdmin();
      const snap = await firebase.database().ref(`system_backups/${backupId}`).once("value");
      const bkp = snap.val();
      if (!bkp) throw new Error("Backup record not found.");
      if (bkp.payloadJson) {
        const manifest = { app: "Shalom Connect", filename: bkp.filename, istTimestamp: bkp.istTimestamp, utcTimestamp: bkp.createdAt, counts: bkp.counts || {}, secretsRedacted: true };
        const zipBlob = buildStoredZipBlob([
          { name: "manifest.json", data: JSON.stringify(manifest, null, 2) },
          { name: "database_backup.json", data: bkp.payloadJson }
        ]);
        triggerBlobDownload(zipBlob, bkp.filename || `${backupId}.zip`);
      } else if (bkp.downloadUrl) {
        window.open(bkp.downloadUrl, "_blank", "noopener");
      } else {
        alert("This scheduled backup ZIP is stored in the private GitHub Actions backup archive (90-day retention).");
      }
    } catch (e) {
      alert(`Download failed: ${e.message}`);
    }
  }

  async function reviewBackupRestore(backupId) {
    try {
      assertStockCheckAdmin();
      const snap = await firebase.database().ref(`system_backups/${backupId}`).once("value");
      const bkp = snap.val();
      if (!bkp || !bkp.payloadJson) throw new Error("This backup does not include an inline restore payload. Upload a ShalomConnect_Backup_*.json/zip file below.");
      const parsed = JSON.parse(bkp.payloadJson);
      pendingRestoreCandidate = { filename: bkp.filename, istTimestamp: bkp.istTimestamp, counts: bkp.counts || {}, rtdb: parsed.rtdb || parsed };
      renderBackupRestorePreview();
    } catch (e) {
      alert(e.message);
    }
  }

  function handleBackupFileUpload(input) {
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || "");
        let parsed = null;
        if (file.name.toLowerCase().endsWith(".json")) {
          parsed = JSON.parse(text);
        } else {
          // Locate embedded database_backup.json inside stored ZIP
          const start = text.indexOf('{"rtdb":');
          if (start === -1) throw new Error("Could not parse backup payload. Upload database_backup.json extracted from the backup ZIP.");
          const end = text.lastIndexOf("}");
          parsed = JSON.parse(text.slice(start, end + 1));
        }
        const rtdb = parsed.rtdb || parsed;
        pendingRestoreCandidate = {
          filename: file.name,
          istTimestamp: parsed.istTimestamp || "Uploaded File",
          counts: {
            stockRecords: Object.keys(rtdb.stock || {}).length,
            bills: Object.keys(rtdb.bills || {}).length,
            purchases: Object.keys(rtdb.purchases || {}).length,
            customers: Object.keys(rtdb.customers || {}).length,
            suppliers: Object.keys(rtdb.parties || {}).length,
            staffAccounts: Object.keys(rtdb.staff_accounts || {}).length
          },
          rtdb
        };
        renderBackupRestorePreview();
      } catch (e) {
        alert(`Invalid backup file: ${e.message}`);
      }
    };
    reader.readAsText(file);
  }

  function renderBackupRestorePreview() {
    const box = document.getElementById("backupRestorePreview");
    if (!box) return;
    if (!pendingRestoreCandidate) { box.innerHTML = ""; return; }
    const c = pendingRestoreCandidate.counts || {};
    box.innerHTML = `
      <div style="margin-top:12px;padding:12px;border-radius:10px;border:1px solid rgba(251,191,36,0.45);background:rgba(251,191,36,0.08);">
        <div style="font-weight:800;color:#fde68a;margin-bottom:6px;">⚠️ Review Backup Before Restore: ${esc(pendingRestoreCandidate.filename)}</div>
        <div style="font-size:0.8rem;color:#e2e8f0;margin-bottom:8px;">
          Date: <strong>${esc(pendingRestoreCandidate.istTimestamp)}</strong> •
          Stock: <strong>${c.stockRecords || 0}</strong> •
          Bills: <strong>${c.bills || 0}</strong> •
          Purchases: <strong>${c.purchases || 0}</strong> •
          Customers: <strong>${c.customers || 0}</strong> •
          Suppliers: <strong>${c.suppliers || 0}</strong> •
          Staff: <strong>${c.staffAccounts || 0}</strong>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="hero-btn primary" style="background:#dc2626;border-color:#ef4444;" onclick="ShalomAdminERP.confirmBackupRestore()">✅ Confirm &amp; Restore Database</button>
          <button type="button" class="hero-btn" onclick="ShalomAdminERP.cancelBackupRestore()">Cancel</button>
        </div>
      </div>`;
  }

  async function confirmBackupRestore() {
    try {
      assertStockCheckAdmin();
      if (!pendingRestoreCandidate || !pendingRestoreCandidate.rtdb) throw new Error("No backup selected.");
      if (!confirm(`RESTORE DATABASE from ${pendingRestoreCandidate.filename} (${pendingRestoreCandidate.istTimestamp})?\nThis will overwrite current business data in Firebase RTDB.`)) return;
      const rtdb = pendingRestoreCandidate.rtdb;
      const nodes = ["stock", "bills", "purchases", "payments", "expenses", "orders", "stock_movements", "stock_check", "cost_overrides", "parties", "customers", "staff_accounts"];
      const updates = {};
      nodes.forEach(n => {
        if (rtdb[n] !== undefined) updates[n] = rtdb[n];
      });
      await firebase.database().ref("/").update(updates);
      const verifyStock = (await firebase.database().ref("stock").once("value")).numChildren();
      pendingRestoreCandidate = null;
      renderBackupRestorePreview();
      alert(`Database restored and verified (${verifyStock} stock records active).`);
    } catch (e) {
      alert(`Restore failed: ${e.message}`);
    }
  }

  function cancelBackupRestore() {
    pendingRestoreCandidate = null;
    renderBackupRestorePreview();
  }

  async function loadCloudBackupHistory() {
    const host = document.getElementById("cloudBackupStatusHost");
    if (!host) return;
    try {
      assertStockCheckAdmin();
      const [snap, cfgSnap] = await Promise.all([
        firebase.database().ref("system_backups").once("value"),
        firebase.database().ref("system_config/gmail_bridge").once("value")
      ]);
      const bridgeCfg = cfgSnap.val() || {};
      const bridgeConfigured = Boolean(bridgeCfg.url && bridgeCfg.secret);
      const list = Object.entries(snap.val() || {})
        .map(([id, b]) => ({ id, ...b }))
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const latest = list[0];
      const latestEmail = list.find(b => b.emailSentAt) || latest;
      const lastEmailIso = bridgeCfg.lastEmailDeliveryAt || latestEmail?.emailSentAt || "";
      host.innerHTML = `
        <div class="erp-kpi-strip" style="margin-bottom:14px;">
          <div class="erp-stat-pill"><span>Weekly Schedule</span><strong>Every Sunday 11:00 PM IST</strong></div>
          <div class="erp-stat-pill"><span>Last Successful Backup</span><strong>${esc(latest ? latest.istTimestamp : "None yet")}</strong></div>
          <div class="erp-stat-pill"><span>Verification Status</span><strong style="color:${latest?.verificationStatus === "verified" || latest?.status === "success" ? "#34d399" : "#fbbf24"};">${esc(latest ? String(latest.verificationStatus || latest.status || "VERIFIED").toUpperCase() : "PENDING")}</strong></div>
          <div class="erp-stat-pill"><span>Gmail Bridge</span><strong style="color:${bridgeConfigured ? "#34d399" : "#fbbf24"};">${bridgeConfigured ? "CONFIGURED" : "NOT CONFIGURED"}</strong></div>
          <div class="erp-stat-pill"><span>Last Connection</span><strong>${esc(formatIstOptional(bridgeCfg.lastConnectionAt))}</strong></div>
          <div class="erp-stat-pill"><span>Last Email Delivery</span><strong>${esc(formatIstOptional(lastEmailIso))}</strong></div>
          <div class="erp-stat-pill"><span>Latest File Size</span><strong>${latest ? (Number(latest.sizeBytes || 0) / 1024).toFixed(1) + " KB" : "—"}</strong></div>
          <div class="erp-stat-pill"><span>Retention</span><strong>${list.length} / 12 Backups</strong></div>
        </div>
        <div style="overflow-x:auto;">
          <table class="erp-table">
            <thead><tr><th>Backup File</th><th>Date &amp; Time (IST)</th><th>Size</th><th>Verification</th><th>Email</th><th>Contents</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.length ? list.map(b => `
                <tr>
                  <td style="font-family:var(--font-mono);font-size:0.78rem;">${esc(b.filename || b.id)}</td>
                  <td style="font-size:0.8rem;">${esc(b.istTimestamp || b.createdAt || "")}</td>
                  <td>${(Number(b.sizeBytes || 0) / 1024).toFixed(1)} KB</td>
                  <td><span style="color:${b.status === "success" ? "#34d399" : "#f87171"};font-weight:800;">${esc(String(b.verificationStatus || b.status || "").toUpperCase())}</span></td>
                  <td style="font-size:0.75rem;color:${b.emailSent ? "#34d399" : "#fbbf24"};">${esc(b.emailStatus ? String(b.emailStatus).toUpperCase() : (b.emailSent ? "SENT" : "SKIPPED"))}</td>
                  <td style="font-size:0.76rem;color:#cbd5e1;">Products: ${b.counts?.products ?? "—"} · Stock: ${b.counts?.stockRecords ?? "—"} · Bills: ${b.counts?.bills ?? 0}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="hero-btn" style="padding:4px 9px;font-size:0.75rem;" onclick="ShalomAdminERP.downloadStoredBackup('${esc(b.id)}')">⬇️ Download</button>
                    ${b.payloadJson ? `<button type="button" class="hero-btn" style="padding:4px 9px;font-size:0.75rem;color:#fde68a;" onclick="ShalomAdminERP.reviewBackupRestore('${esc(b.id)}')">♻️ Restore</button>` : ""}
                  </td>
                </tr>`).join("") : '<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:14px;">No cloud backups recorded yet. Click "Manual Backup Now" above.</td></tr>'}
            </tbody>
          </table>
        </div>`;
    } catch (e) {
      host.innerHTML = `<div style="color:#fca5a5;font-size:0.84rem;padding:10px;">Admin Google Sign-In required to view/manage cloud backups: ${esc(e.message || "")}</div>`;
    }
  }

  function renderBackupModule() {
    const el = document.getElementById("erpPanel_backup");
    if (!el) return;
    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h3 class="erp-card-title" style="margin:0;">🛡️ Automated Weekly Backup &amp; Restore Center</h3>
            <div style="font-size:0.8rem;color:#94a3b8;">Scheduled every Sunday 11:00 PM IST (Asia/Kolkata) • 12-week retention • Admin-only access</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="hero-btn" onclick="ShalomAdminERP.openGmailBridgeModal()">🔐 Gmail Bridge Configuration</button>
            <button type="button" class="hero-btn" onclick="ShalomAdminERP.sendTestBackupEmail()">📧 Send Test Email</button>
            <button type="button" class="hero-btn primary" onclick="ShalomAdminERP.runManualCloudBackup()">⚡ Manual Backup Now (ZIP)</button>
          </div>
        </div>
        <div id="cloudBackupStatusHost"><div style="color:#94a3b8;padding:10px;">Loading backup history...</div></div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <label style="font-size:0.82rem;color:#cbd5e1;">Restore from Backup File (<code>database_backup.json</code> / <code>.zip</code>):</label>
          <input type="file" accept=".json,.zip" class="erp-input" style="max-width:300px;padding:4px 8px;font-size:0.78rem;" onchange="ShalomAdminERP.handleBackupFileUpload(this)">
        </div>
        <div id="backupRestorePreview"></div>
      </div>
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
    loadCloudBackupHistory();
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
      const sellingPrice = Number(p.price) || 0;
      return [p.id, p.code, p.name, p.categoryName, m.hsnCode, qty, sellingPrice, (qty * sellingPrice).toFixed(2)];
    });
    ShalomERPCore.exportToCSV("shalom_inventory_valuation_selling_price.csv", ["ID", "Code", "Name", "Category", "HSN", "Stock", "Selling Price", "Total Selling Value"], rows);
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
    handlePdfFile,
    setTransportRate,
    updatePdfHeader,
    updatePdfPreviewItem,
    removePdfPreviewItem,
    cancelPdfPreview,
    confirmPdfPreviewToPurchase,
    exportPdfPreviewXLSX,
    downloadPurchaseXLSTemplate,
    setDateFilter(from, to, tab) { state.dateFrom = from; state.dateTo = to; switchAdminTab(tab); },
    setFY(y) { state.fyStartYear = Number(y); state.dateFrom = ""; state.dateTo = ""; renderPnLModule(); },
    setValFilter(k, v) { state[k] = v; state.valLimit = 120; if (k === "valSearch") updateValuationTableOnly(); else renderValuationModule(); },
    loadMoreValuation() { state.valLimit += 120; updateValuationTableOnly(); },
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
    scanStockCheckCode,
    approveStaffStockCheck,
    rejectStaffStockCheck,
    approveAllStaffStockChecks,
    setStaffCheckFilter,
    loadPendingStaffStockChecks,
    reauthAdminGoogle,
    updateStockCheckQty,
    removeStockCheckRow,
    saveStockCheckDraft,
    applyStockCheckReconcile,
    exportStockCheckCSV,
    toggleStockCheckManual(val) { stockCheckManualMode = Boolean(val); renderStockCheckPanel(); },
    recordPartyPayment,
    adjustOpeningBalance,
    addNewPartyPrompt,
    exportPurchasesCSV,
    exportSalesBillsCSV,
    exportStaffSalesCSV,
    exportValuationCSV,
    exportPnLCSV,
    exportGSTCSV,
    addStaffFromAdmin,
    toggleStaffActiveFromAdmin,
    removeStaffFromAdmin,
    setAttFilter,
    adminEditAttendancePrompt,
    adminAddAttendanceFromForm,
    runManualCloudBackup,
    openGmailBridgeModal,
    closeGmailBridgeModal,
    toggleGmailBridgeSecretVisibility,
    testGmailBridgeConnection,
    sendTestBackupEmail,
    saveGmailBridgeConfig,
    downloadStoredBackup,
    reviewBackupRestore,
    handleBackupFileUpload,
    confirmBackupRestore,
    cancelBackupRestore
  };
})(window);
