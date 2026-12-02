/**
 * Shalom Kerala Stores — Admin Dashboard UI for Operations, Plans & Reminders
 * Renders into #erpPanel_opsAutomation using ShalomOps.
 */
(function (global) {
  let activeSubTab = "reminders";

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fmt(n) {
    return "₹" + (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function updateOpsBadge() {
    const badge = document.getElementById("opsAlertBadge");
    if (!badge || typeof ShalomOps === "undefined") return;
    const dueCount = ShalomOps.getDueReminders().length;
    const expAlerts = ShalomOps.getExpiryBatches().filter(b => {
      const c = ShalomOps.classifyExpiry(b);
      return ["expired", "critical", "urgent"].includes(c.level);
    }).length;
    const lowStock = ShalomOps.evaluateEssentialsAgainstLiveStock().filter(e => e.needsReorder).length;
    const total = dueCount + expAlerts + lowStock;
    badge.textContent = total > 0 ? total : "";
    badge.style.display = total > 0 ? "inline-block" : "none";
  }

  function renderOpsModule(subTab) {
    if (subTab) activeSubTab = subTab;
    const el = document.getElementById("erpPanel_opsAutomation");
    if (!el || typeof ShalomOps === "undefined") return;

    updateOpsBadge();
    const due = ShalomOps.getDueReminders();
    const stats = ShalomOps.getChecklistStats();
    const todayRoster = ShalomOps.getTodayRoster();
    const essentials = ShalomOps.evaluateEssentialsAgainstLiveStock();
    const lowStockCount = essentials.filter(e => e.needsReorder).length;
    const expiryBatches = ShalomOps.getExpiryBatches();
    const expAlertCount = expiryBatches.filter(b => {
      const c = ShalomOps.classifyExpiry(b);
      return ["expired", "critical", "urgent", "warning"].includes(c.level);
    }).length;
    const handovers = ShalomOps.getCashHandovers();
    const pendingAck = handovers.filter(h => !h.ownerAck).length;
    const isHi = ShalomOps.getOpsLang && ShalomOps.getOpsLang() === "hi";
    const HI = ShalomOps.HI_TEXT || {};

    const tabBtn = (id, label) => `
      <button class="hero-btn ${activeSubTab === id ? "primary" : ""}" style="padding:7px 12px;font-size:0.8rem;" onclick="ShalomOpsDashboard.render('${id}')">${label}</button>`;

    el.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h3 class="erp-card-title" style="margin-bottom:4px;">${isHi ? "⚡ संचालन, सुचारू योजनाएं और स्वचालित रिमाइंडर" : "⚡ Operations, Smooth-Running Plans &amp; Automated Reminders"}</h3>
            <div style="font-size:0.8rem;color:#9bb2a7;">
              ${esc(isHi ? HI.hoursWeekdays : ShalomOps.STORE_HOURS.weekdays)} • ${esc(isHi ? "रविवार: बंद" : ShalomOps.STORE_HOURS.sunday)} • ${isHi ? "आज" : "Today"} (${esc(isHi ? (HI.days[todayRoster.dayName] || todayRoster.dayName) : todayRoster.dayName)}): ${isHi ? HI.openLabel : "Open"} <b>${esc(todayRoster.opening)}</b> | ${isHi ? "बिलिंग" : "Billing"} <b>${esc(todayRoster.billing)}</b> | ${isHi ? HI.stockLabel : "Stock"} <b>${esc(todayRoster.stockCheck)}</b> | ${isHi ? HI.closeLabel : "Close"} <b>${esc(todayRoster.closing)}</b>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button class="hero-btn ${!isHi ? "primary" : ""}" style="padding:6px 10px;font-size:0.78rem;" onclick="ShalomOps.setOpsLang('en');ShalomOpsDashboard.render()">EN</button>
            <button class="hero-btn ${isHi ? "primary" : ""}" style="padding:6px 10px;font-size:0.78rem;" onclick="ShalomOps.setOpsLang('hi');ShalomOpsDashboard.render()">हिंदी</button>
            <button class="hero-btn" style="padding:6px 12px;font-size:0.78rem;" onclick="ShalomOps.requestDesktopNotificationPermission(); alert('Desktop notification permission requested.');">🔔 Enable Desktop Alerts</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px;">
          <div style="background:rgba(0,0,0,0.28);border:1px solid ${due.length ? "#f59e0b" : "rgba(212,175,55,0.2)"};border-radius:10px;padding:10px;">
            <div style="font-size:0.74rem;color:#9bb2a7;">Due Reminders</div>
            <div style="font-size:1.3rem;font-weight:800;color:${due.length ? "#fbbf24" : "#34d399"};">${due.length}</div>
          </div>
          <div style="background:rgba(0,0,0,0.28);border:1px solid rgba(212,175,55,0.2);border-radius:10px;padding:10px;">
            <div style="font-size:0.74rem;color:#9bb2a7;">Today's Checklists</div>
            <div style="font-size:1.3rem;font-weight:800;color:#f4df91;">${stats.completed}/${stats.total} (${stats.pct}%)</div>
          </div>
          <div style="background:rgba(0,0,0,0.28);border:1px solid ${expAlertCount ? "#ef4444" : "rgba(212,175,55,0.2)"};border-radius:10px;padding:10px;">
            <div style="font-size:0.74rem;color:#9bb2a7;">Near-Expiry / Expired</div>
            <div style="font-size:1.3rem;font-weight:800;color:${expAlertCount ? "#f87171" : "#34d399"};">${expAlertCount}</div>
          </div>
          <div style="background:rgba(0,0,0,0.28);border:1px solid ${lowStockCount ? "#f59e0b" : "rgba(212,175,55,0.2)"};border-radius:10px;padding:10px;">
            <div style="font-size:0.74rem;color:#9bb2a7;">Low-Stock Essentials</div>
            <div style="font-size:1.3rem;font-weight:800;color:${lowStockCount ? "#fbbf24" : "#34d399"};">${lowStockCount}</div>
          </div>
          <div style="background:rgba(0,0,0,0.28);border:1px solid rgba(212,175,55,0.2);border-radius:10px;padding:10px;">
            <div style="font-size:0.74rem;color:#9bb2a7;">Handovers Pending Ack</div>
            <div style="font-size:1.3rem;font-weight:800;color:${pendingAck ? "#38bdf8" : "#34d399"};">${pendingAck}</div>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid rgba(212,175,55,0.18);padding-top:12px;">
          ${tabBtn("reminders", `⏰ Reminders (${due.length})`)}
          ${tabBtn("checklists", `📋 Roster &amp; Checklists (${stats.pct}%)`)}
          ${tabBtn("expiry", `⏳ Expiry &amp; FEFO (${expAlertCount})`)}
          ${tabBtn("essentials", `📦 Essentials &amp; Reorder (${lowStockCount})`)}
          ${tabBtn("handover", `💵 Cash Handovers (${pendingAck})`)}
          ${tabBtn("plans", "🗓️ 14-Day &amp; Christmas Plans")}
        </div>
      </div>
      <div id="opsSubTabBody"></div>
    `;

    const body = document.getElementById("opsSubTabBody");
    if (activeSubTab === "reminders") renderRemindersTab(body, due);
    else if (activeSubTab === "checklists") renderChecklistsTab(body);
    else if (activeSubTab === "expiry") renderExpiryTab(body, expiryBatches);
    else if (activeSubTab === "essentials") renderEssentialsTab(body, essentials);
    else if (activeSubTab === "handover") renderHandoverTab(body, handovers);
    else if (activeSubTab === "plans") renderPlansTab(body);
  }

  function renderRemindersTab(container, due) {
    const all = ShalomOps.getReminders();
    const isHi = ShalomOps.getOpsLang && ShalomOps.getOpsLang() === "hi";
    const HI = ShalomOps.HI_TEXT || {};
    const remTitle = (r) => (isHi && HI.reminders && HI.reminders[r.id]) ? HI.reminders[r.id].title : r.title;
    const remDesc = (r) => (isHi && HI.reminders && HI.reminders[r.id]) ? HI.reminders[r.id].desc : r.description;
    container.innerHTML = `
      ${due.length ? `
        <div class="erp-card" style="border-color:#f59e0b;margin-bottom:16px;">
          <h4 class="erp-card-title" style="color:#fbbf24;">${isHi ? "⏰ अभी देय और लंबित रिमाइंडर" : "⏰ Due &amp; Overdue Reminders Right Now"}</h4>
          ${due.map(r => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:10px;background:rgba(245,158,11,0.1);border-radius:8px;margin-bottom:8px;">
              <div>
                <div style="font-weight:700;color:#fff;">[${esc(r.time)}] ${esc(remTitle(r))}</div>
                <div style="font-size:0.8rem;color:#cbd5e1;">${esc(remDesc(r))} • ${isHi ? "जिम्मेदार" : "Owner"}: <b>${esc(r.owner)}</b></div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="hero-btn primary" style="padding:5px 10px;font-size:0.78rem;" onclick="ShalomOps.markReminderStatus('${r.id}','done');ShalomOpsDashboard.render('reminders')">${isHi ? "✓ पूर्ण" : "✓ Done"}</button>
                <button class="hero-btn" style="padding:5px 10px;font-size:0.78rem;" onclick="ShalomOps.snoozeReminder('${r.id}',15);ShalomOpsDashboard.render('reminders')">${isHi ? "⏰ 15 मिनट" : "⏰ 15m"}</button>
                <a class="hero-btn" style="padding:5px 10px;font-size:0.78rem;text-decoration:none;background:#166534;color:#fff;" target="_blank" href="${ShalomOps.buildWhatsAppReminderURL(remTitle(r), remDesc(r))}">💬 WhatsApp</a>
              </div>
            </div>
          `).join("")}
        </div>` : `<div class="erp-card" style="margin-bottom:16px;color:#34d399;font-weight:600;">${isHi ? "✅ वर्तमान समय के सभी देय रिमाइंडर पूरे हो चुके हैं!" : "✅ All due reminders for the current time are up to date!"}</div>`}

      <div class="erp-card" style="margin-bottom:16px;">
        <h4 class="erp-card-title">➕ Add Custom Operational Reminder</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:8px;">
          <input id="newRemTitle" class="auth-input" style="padding:8px 10px;" placeholder="Reminder title (e.g. Fish arrival check)">
          <input id="newRemTime" type="time" class="auth-input" style="padding:8px 10px;" value="11:00">
          <select id="newRemFreq" class="auth-input" style="padding:8px 10px;">
            <option value="mon-sat">Mon–Sat (Store Days)</option>
            <option value="daily">Every Day</option>
            <option value="weekly-mon">Weekly (Monday)</option>
            <option value="weekly-sat">Weekly (Saturday)</option>
            <option value="monthly-1">Monthly (1st)</option>
          </select>
          <input id="newRemOwner" class="auth-input" style="padding:8px 10px;" placeholder="Owner (Anjana/Suresh/Ramesh)">
        </div>
        <div style="display:flex;gap:8px;">
          <input id="newRemDesc" class="auth-input" style="padding:8px 10px;flex:1;" placeholder="Action & expected evidence...">
          <button class="hero-btn primary" onclick="ShalomOpsDashboard.addReminder()">+ Add Reminder</button>
        </div>
      </div>

      <div class="erp-card">
        <h4 class="erp-card-title">📅 Full Automation &amp; Reminder Schedule</h4>
        <div style="overflow-x:auto;">
          <table class="party-table">
            <thead><tr><th>Time</th><th>Frequency</th><th>Reminder</th><th>Owner</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${all.map(r => `
                <tr>
                  <td><strong style="font-family:var(--font-mono);color:#f4df91;">${esc(r.time)}</strong></td>
                  <td><span class="kpi-badge">${esc(r.frequency)}</span></td>
                  <td><strong>${esc(remTitle(r))}</strong><br><small style="color:#94a3b8;">${esc(remDesc(r))}</small></td>
                  <td>${esc(r.owner)}</td>
                  <td>${r.enabled ? '<span style="color:#34d399;font-weight:700;">Active</span>' : '<span style="color:#94a3b8;">Paused</span>'}</td>
                  <td style="white-space:nowrap;">
                    <button class="hero-btn" style="padding:4px 8px;font-size:0.74rem;" onclick="ShalomOps.toggleReminderEnabled('${r.id}');ShalomOpsDashboard.render('reminders')">${r.enabled ? "Pause" : "Enable"}</button>
                    <a class="hero-btn" style="padding:4px 8px;font-size:0.74rem;text-decoration:none;" target="_blank" href="${ShalomOps.buildWhatsAppReminderURL(r.title, r.description)}">💬</a>
                    ${r.custom ? `<button class="hero-btn" style="padding:4px 8px;font-size:0.74rem;color:#f87171;" onclick="ShalomOps.deleteCustomReminder('${r.id}');ShalomOpsDashboard.render('reminders')">🗑</button>` : ""}
                  </td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderChecklistsTab(container) {
    const day = ShalomOps.getDayChecklists();
    const roster = ShalomOps.getRoster();
    const isHi = ShalomOps.getOpsLang && ShalomOps.getOpsLang() === "hi";
    const HI = ShalomOps.HI_TEXT || {};
    const staffOptions = ["Anjana", "Suresh", "Ramesh", "John Joy (Owner)", "Closed"];
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    const renderChecklistGroup = (key, title) => `
      <div class="erp-card" style="margin-bottom:14px;">
        <h4 class="erp-card-title">${title}</h4>
        ${ShalomOps.CHECKLIST_TEMPLATES[key].map(item => {
          const st = day.items[item.id] || {};
          const labelText = isHi && HI.checklist ? (HI.checklist[item.id] || item.text) : item.text;
          return `
            <label style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06);cursor:pointer;font-size:0.86rem;color:${st.done ? "#86efac" : "#e2e8f0"};">
              <input type="checkbox" ${st.done ? "checked" : ""} onchange="ShalomOps.toggleChecklistItem('${item.id}','Owner/Admin',this.checked);ShalomOpsDashboard.render('checklists')" style="accent-color:#10b981;">
              <span style="flex:1;">${esc(labelText)}</span>
              ${st.done ? `<small style="color:#94a3b8;">✓ ${esc(st.by || "")}</small>` : ""}
            </label>`;
        }).join("")}
      </div>`;

    container.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <h4 class="erp-card-title">${isHi ? "👥 साप्ताहिक स्टाफ ड्यूटी रोस्टर (अंजना, सुरेश और रमेश)" : "👥 Weekly Staff Duty Roster (Anjana, Suresh &amp; Ramesh)"}</h4>
        <div style="overflow-x:auto;">
          <table class="party-table">
            <thead><tr><th>${isHi ? "दिन" : "Day"}</th><th>${isHi ? "खोलना" : "Opening"}</th><th>${isHi ? "बिलिंग" : "Billing"}</th><th>${isHi ? "स्टॉक जांच" : "Stock Check"}</th><th>${isHi ? "एक्सपायरी जांच" : "Expiry Check"}</th><th>${isHi ? "बंद करना" : "Closing"}</th></tr></thead>
            <tbody>
              ${days.map(d => {
                const r = roster[d] || {};
                const sel = (field) => `
                  <select class="auth-input" style="padding:4px 6px;font-size:0.78rem;" onchange="ShalomOpsDashboard.updateRosterCell('${d}','${field}',this.value)">
                    ${staffOptions.map(o => `<option value="${esc(o)}" ${r[field] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}
                  </select>`;
                return `<tr><td><strong>${isHi ? (HI.days[d] || d) : d}</strong></td><td>${sel("opening")}</td><td>${sel("billing")}</td><td>${sel("stockCheck")}</td><td>${sel("expiryCheck")}</td><td>${sel("closing")}</td></tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
      ${renderChecklistGroup("opening", isHi ? HI.secOpening : "🌅 Opening Checklist (Before 10:00 AM)")}
      ${renderChecklistGroup("during", isHi ? HI.secDuring : "🛒 During-Shift Checklist (10:00 AM – 8:30 PM)")}
      ${renderChecklistGroup("closing", isHi ? HI.secClosing : "🌙 Closing Checklist (8:30 PM)")}
    `;
  }

  function renderExpiryTab(container, batches) {
    container.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <h4 class="erp-card-title">➕ Log Batch &amp; Expiry Date (FEFO Control)</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:8px;">
          <input id="expName" class="auth-input" style="padding:8px 10px;" placeholder="Product name (e.g. Elite Plum Cake)">
          <input id="expBatch" class="auth-input" style="padding:8px 10px;" placeholder="Batch / Lot #">
          <input id="expDate" type="date" class="auth-input" style="padding:8px 10px;">
          <input id="expQty" type="number" class="auth-input" style="padding:8px 10px;" placeholder="Qty" value="1">
          <input id="expUnit" class="auth-input" style="padding:8px 10px;" placeholder="Unit (pkt/kg)" value="pcs">
        </div>
        <button class="hero-btn primary" onclick="ShalomOpsDashboard.addExpiry()">+ Add Expiry Batch</button>
      </div>

      <div class="erp-card">
        <h4 class="erp-card-title">⏳ Expiry &amp; Freshness Register (30 / 14 / 7 / 2-Day Alerts)</h4>
        <div style="overflow-x:auto;">
          <table class="party-table">
            <thead><tr><th>Product</th><th>Batch</th><th>Expiry Date</th><th>Qty</th><th>Alert Level</th><th>Actions</th></tr></thead>
            <tbody>
              ${batches.length ? batches.map(b => {
                const c = ShalomOps.classifyExpiry(b);
                const colorMap = { expired: "#ef4444", critical: "#f87171", urgent: "#f59e0b", warning: "#fbbf24", notice: "#38bdf8", ok: "#34d399" };
                const col = colorMap[c.level] || "#94a3b8";
                return `
                  <tr>
                    <td><strong>${esc(b.productName)}</strong></td>
                    <td>${esc(b.batchNo)}</td>
                    <td style="font-family:var(--font-mono);">${esc(b.expiryDate)}</td>
                    <td>${esc(b.qty)} ${esc(b.unit)}</td>
                    <td style="color:${col};font-weight:700;">${esc(c.label)}</td>
                    <td style="white-space:nowrap;">
                      ${b.status === "active" ? `
                        <button class="hero-btn" style="padding:4px 8px;font-size:0.74rem;" onclick="ShalomOps.updateExpiryStatus('${b.id}','isolated');ShalomOpsDashboard.render('expiry')">Isolate</button>
                        <button class="hero-btn" style="padding:4px 8px;font-size:0.74rem;" onclick="ShalomOps.updateExpiryStatus('${b.id}','disposed');ShalomOpsDashboard.render('expiry')">Dispose</button>
                        <button class="hero-btn" style="padding:4px 8px;font-size:0.74rem;" onclick="ShalomOps.updateExpiryStatus('${b.id}','returned');ShalomOpsDashboard.render('expiry')">Return</button>
                      ` : `<span style="color:#94a3b8;">${esc(b.status.toUpperCase())}</span>`}
                    </td>
                  </tr>`;
              }).join("") : '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:18px;">No batches logged yet. Add expiry-sensitive products above.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderEssentialsTab(container, essentials) {
    const reorderItems = essentials.filter(e => e.needsReorder);
    const waText = reorderItems.length
      ? reorderItems.map(i => `• ${i.name}: Current ${i.currentStock}, Reorder ${i.reorderQty} ${i.unit}`).join("\n")
      : "All essential items are above minimum thresholds.";

    container.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <h4 class="erp-card-title" style="margin:0;">📦 Essential Products &amp; Auto Purchase Suggestions</h4>
          <a class="hero-btn primary" style="text-decoration:none;font-size:0.8rem;" target="_blank" href="${ShalomOps.buildWhatsAppReminderURL("Purchase Suggestion List", waText)}">💬 Send Reorder List via WhatsApp</a>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:10px;">
          <input id="essName" class="auth-input" style="padding:8px 10px;" placeholder="Essential product name">
          <input id="essCat" class="auth-input" style="padding:8px 10px;" placeholder="Category" value="Kerala Essentials">
          <input id="essMin" type="number" class="auth-input" style="padding:8px 10px;" placeholder="Min Stock" value="10">
          <input id="essReorder" type="number" class="auth-input" style="padding:8px 10px;" placeholder="Reorder Qty" value="25">
          <input id="essUnit" class="auth-input" style="padding:8px 10px;" placeholder="Unit" value="pcs">
        </div>
        <button class="hero-btn" onclick="ShalomOpsDashboard.addEssential()">+ Add Essential Threshold</button>
      </div>

      <div class="erp-card">
        <div style="overflow-x:auto;">
          <table class="party-table">
            <thead><tr><th>Essential Item</th><th>Matched Catalogue SKU</th><th>Live Stock</th><th>Min Threshold</th><th>Suggested Reorder</th><th>Action</th></tr></thead>
            <tbody>
              ${essentials.map(e => `
                <tr>
                  <td><strong>${esc(e.name)}</strong><br><small style="color:#94a3b8;">${esc(e.category)}</small></td>
                  <td>${e.matchedProductName ? esc(e.matchedProductName) : '<span style="color:#94a3b8;">Not matched</span>'}</td>
                  <td style="font-weight:800;color:${e.isOut ? "#ef4444" : e.needsReorder ? "#fbbf24" : "#34d399"};">${e.currentStock !== null ? `${e.currentStock} ${esc(e.unit)}` : "Unlinked"}</td>
                  <td>${e.minQty} ${esc(e.unit)}</td>
                  <td>${e.needsReorder ? `<strong style="color:#fbbf24;">Order ${e.reorderQty} ${esc(e.unit)}</strong>` : '<span style="color:#34d399;">OK</span>'}</td>
                  <td><button class="hero-btn" style="padding:4px 8px;font-size:0.74rem;color:#f87171;" onclick="ShalomOps.removeEssentialThreshold('${e.id}');ShalomOpsDashboard.render('essentials')">Remove</button></td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderHandoverTab(container, handovers) {
    container.innerHTML = `
      <div class="erp-card" style="margin-bottom:16px;">
        <h4 class="erp-card-title">💵 Record Shift Cash Handover</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:8px;">
          <input id="admHndStaff" class="auth-input" style="padding:8px 10px;" placeholder="Staff (Anjana/Suresh/Ramesh)">
          <input id="admHndFloat" type="number" class="auth-input" style="padding:8px 10px;" placeholder="Opening Float ₹">
          <input id="admHndExpected" type="number" class="auth-input" style="padding:8px 10px;" placeholder="Expected Cash ₹">
          <input id="admHndCounted" type="number" class="auth-input" style="padding:8px 10px;" placeholder="Counted Cash ₹">
          <input id="admHndUpi" type="number" class="auth-input" style="padding:8px 10px;" placeholder="UPI Total ₹">
          <input id="admHndRef" class="auth-input" style="padding:8px 10px;" placeholder="UPI Settlement Ref">
        </div>
        <div style="display:flex;gap:8px;">
          <input id="admHndNotes" class="auth-input" style="padding:8px 10px;flex:1;" placeholder="Variance explanation / notes">
          <button class="hero-btn primary" onclick="ShalomOpsDashboard.addHandover()">Record Handover</button>
        </div>
      </div>

      <div class="erp-card">
        <h4 class="erp-card-title">🧾 Shift Cash Handover History</h4>
        <div style="overflow-x:auto;">
          <table class="party-table">
            <thead><tr><th>Date</th><th>Staff</th><th>Float</th><th>Expected</th><th>Counted</th><th>Variance</th><th>UPI</th><th>Owner Ack</th></tr></thead>
            <tbody>
              ${handovers.length ? handovers.map(h => `
                <tr>
                  <td>${esc(h.date)}</td>
                  <td><strong>${esc(h.staffName)}</strong></td>
                  <td>${fmt(h.openingFloat)}</td>
                  <td>${fmt(h.expectedCash)}</td>
                  <td>${fmt(h.countedCash)}</td>
                  <td style="font-weight:800;color:${h.variance === 0 ? "#34d399" : "#f87171"};">${fmt(h.variance)}</td>
                  <td>${fmt(h.upiTotal)}</td>
                  <td>${h.ownerAck ? '<span style="color:#34d399;font-weight:700;">✓ Acknowledged</span>' : `<button class="hero-btn primary" style="padding:4px 8px;font-size:0.74rem;" onclick="ShalomOps.acknowledgeCashHandover('${h.id}');ShalomOpsDashboard.render('handover')">Acknowledge</button>`}</td>
                </tr>`).join("") : '<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:18px;">No shift handovers recorded yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderPlansTab(container) {
    const plans = ShalomOps.getPlans();
    const renderPlanList = (groupKey, title, list) => {
      const done = list.filter(x => x.status === "done").length;
      return `
        <div class="erp-card" style="margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h4 class="erp-card-title" style="margin:0;">${title}</h4>
            <span style="color:#f4df91;font-weight:700;font-size:0.85rem;">${done}/${list.length} Completed</span>
          </div>
          ${list.map(item => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
              <div style="flex:1;min-width:220px;">
                <span class="kpi-badge" style="margin-right:6px;">${esc(item.day || item.phase)}</span>
                <strong style="color:${item.status === "done" ? "#86efac" : "#fff"};">${esc(item.title)}</strong>
                ${item.notes ? `<div style="font-size:0.76rem;color:#94a3b8;margin-top:2px;">${esc(item.notes)}</div>` : ""}
              </div>
              <select class="auth-input" style="width:auto;padding:5px 8px;font-size:0.78rem;" onchange="ShalomOps.updatePlanStep('${groupKey}','${item.id}',this.value);ShalomOpsDashboard.render('plans')">
                <option value="pending" ${item.status === "pending" ? "selected" : ""}>Pending</option>
                <option value="in_progress" ${item.status === "in_progress" ? "selected" : ""}>In Progress</option>
                <option value="done" ${item.status === "done" ? "selected" : ""}>Done</option>
              </select>
            </div>
          `).join("")}
        </div>`;
    };

    container.innerHTML =
      renderPlanList("fourteenDay", "🚀 First 14-Day Action Plan (Blueprint Sec. 23)", plans.fourteenDay || []) +
      renderPlanList("christmasCampaign", "🎄 Christmas 2026 Google Ads & Business Profile Plan (Blueprint Sec. 27)", plans.christmasCampaign || []);
  }

  global.ShalomOpsDashboard = {
    render: renderOpsModule,
    updateOpsBadge,
    addReminder() {
      try {
        ShalomOps.addCustomReminder({
          title: document.getElementById("newRemTitle").value,
          time: document.getElementById("newRemTime").value,
          frequency: document.getElementById("newRemFreq").value,
          owner: document.getElementById("newRemOwner").value,
          description: document.getElementById("newRemDesc").value
        });
        renderOpsModule("reminders");
      } catch (e) { alert(e.message); }
    },
    updateRosterCell(dayName, field, val) {
      const r = ShalomOps.getRoster();
      if (!r[dayName]) r[dayName] = {};
      r[dayName][field] = val;
      ShalomOps.saveRoster(r);
    },
    addExpiry() {
      try {
        ShalomOps.addExpiryBatch({
          productName: document.getElementById("expName").value,
          batchNo: document.getElementById("expBatch").value,
          expiryDate: document.getElementById("expDate").value,
          qty: document.getElementById("expQty").value,
          unit: document.getElementById("expUnit").value
        });
        renderOpsModule("expiry");
      } catch (e) { alert(e.message); }
    },
    addEssential() {
      try {
        ShalomOps.addEssentialThreshold({
          name: document.getElementById("essName").value,
          category: document.getElementById("essCat").value,
          minQty: document.getElementById("essMin").value,
          reorderQty: document.getElementById("essReorder").value,
          unit: document.getElementById("essUnit").value
        });
        renderOpsModule("essentials");
      } catch (e) { alert(e.message); }
    },
    addHandover() {
      ShalomOps.recordCashHandover({
        staffName: document.getElementById("admHndStaff").value || "Staff",
        openingFloat: document.getElementById("admHndFloat").value,
        expectedCash: document.getElementById("admHndExpected").value,
        countedCash: document.getElementById("admHndCounted").value,
        upiTotal: document.getElementById("admHndUpi").value,
        upiRef: document.getElementById("admHndRef").value,
        notes: document.getElementById("admHndNotes").value,
        ownerAck: true
      });
      renderOpsModule("handover");
    }
  };
})(window);
