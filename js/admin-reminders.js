/**
 * Shalom Kerala Stores — Admin-Only "Urgent Human Interference & Reminder" Center
 * Strictly for Admin Dashboard (hidden from counter staff on billing/inventory).
 * Persists state in Firebase (/shalom_ops/admin_reminders) with localStorage fallback.
 */
(function (global) {
  const LS_REMINDERS_KEY = "shalom_admin_human_reminders_v1";
  const LS_BROWSER_ALERTS_KEY = "shalom_admin_browser_alerts";
  const ADMIN_WA = "917379325499";

  const GOOGLE_ADS_COPY_TEXT =
`Campaign: Shalom Kerala Stores - Gorakhpur Local
Final URL: https://store.shalomconnect.in/?utm_source=google&utm_medium=cpc&utm_campaign=shalom_kerala_stores
Radius: 5 km primary & 10 km delivery around Basharatpur, Gorakhpur, UP 273004
Schedule: Mon-Sat 09:30-20:30 IST | Call Ext: +91 73793 25499

Headlines (<=30 chars):
1. Shalom Kerala Stores Gorakhpur
2. Open All Day 10 AM – 8:30 PM
3. 1,280+ Kerala Items in Stock
4. Fresh Sea Fish & Kappa Fri-Sat
5. Pavizham & Double Horse Rice
6. Eastern & Nirapara Masalas
7. Pure Coconut Oil & Jaggery
8. Bibles & Church Articles
9. Delivery in Gorakhpur ₹50
10. Call +91 73793 25499 to Order

Descriptions (<=90 chars):
1. Visit Opp. Chaturvedi Cancer Hospital, Basharatpur. Mon–Sat 10 AM–8:30 PM, no break!
2. 1,280+ Kerala groceries, rice, masalas, coconut oil, kasavu mundu, cookware & Bibles.
3. Fresh sea fish, kappa & Kerala bananas every Fri & Sat. Free pickup or ₹50/₹100 del.
4. Order online at store.shalomconnect.in or WhatsApp +91 73793 25499. UPI 7379325499@ybl`;

  const DEFAULT_QUEUE_A = [
    {
      id: "qa-gbp-verify",
      queue: "A",
      priority: "Urgent",
      title: "Verify Google Business Profile Ownership",
      why: "Requires your Google account login and SMS/video verification at the Basharatpur shop.",
      checklist: [
        "Set primary category to: Indian grocery store",
        "Update website to: https://store.shalomconnect.in",
        "Confirm Mon–Sat 10:00 AM – 8:30 PM (Sunday Closed)"
      ],
      primaryLink: { label: "🔗 Open Google Business Profile", url: "https://business.google.com" },
      copyText: "Shalom Kerala Stores | Opposite Chaturvedi Cancer Hospital, Medical College Road, Basharatpur, Gorakhpur, Uttar Pradesh 273004 | +91 73793 25499 | https://store.shalomconnect.in | Mon-Sat 10:00 AM - 8:30 PM",
      copyLabel: "📋 Copy Store NAP & Hours",
      status: "pending",
      snoozedUntil: 0
    },
    {
      id: "qa-google-ads",
      queue: "A",
      priority: "Urgent",
      title: "Pause Closed \"Meme Kerala Restaurant\" Ads & Launch Store Campaign",
      why: "Google Ads requires manual account login and billing approval.",
      checklist: [
        "Pause any old Meme Kerala Restaurant campaigns",
        "Create Search/Local campaign using campaign-kit/google-ads-import.csv",
        "Set 5 km primary & 10 km delivery radius around Basharatpur (Mon–Sat 09:30–20:30)"
      ],
      primaryLink: { label: "📢 Open Google Ads", url: "https://ads.google.com/ups/routing?source=206&subid=xs-ip-gemini-adlt" },
      copyText: GOOGLE_ADS_COPY_TEXT,
      copyLabel: "📋 Copy Ad Copy",
      status: "pending",
      snoozedUntil: 0
    },
    {
      id: "qa-review-link",
      queue: "A",
      priority: "High Priority",
      title: "Paste Your Direct Google Review Link into Admin Settings",
      why: "Unlocked once GBP verification is approved; pasting it here activates automatic review links on all customer WhatsApp bills.",
      checklist: [
        "Copy your short Google Review link from GBP Dashboard",
        "Paste into 'Google Review URL' below and click Save"
      ],
      jumpToInputId: "adminGoogleReviewInput",
      jumpLabel: "🎯 Jump to Review Link Input",
      status: "pending",
      snoozedUntil: 0
    },
    {
      id: "qa-gsc-sitemap",
      queue: "A",
      priority: "Medium Priority",
      title: "Submit sitemap.xml to Google Search Console",
      why: "One-time domain verification in Google Search Console so all 1,280+ product pages index for free organic Gorakhpur traffic.",
      checklist: [
        "Verify store.shalomconnect.in in Google Search Console",
        "Submit sitemap URL: https://store.shalomconnect.in/sitemap.xml"
      ],
      primaryLink: { label: "🔍 Open Search Console", url: "https://search.google.com/search-console" },
      copyText: "https://store.shalomconnect.in/sitemap.xml",
      copyLabel: "📋 Copy Sitemap URL",
      status: "pending",
      snoozedUntil: 0
    }
  ];

  const DEFAULT_QUEUE_B = [
    {
      id: "qb-thu-fri-fresh",
      queue: "B",
      priority: "Recurring",
      scheduleLabel: "Every Thursday (5:00 PM) & Friday (9:30 AM) IST",
      scheduleRule: { days: ["Thu", "Fri"], times: { Thu: "17:00", Fri: "09:30" } },
      title: "Fresh Sea Fish, Tapioca & Banana Post + Real Photos",
      why: "Snap 2–3 real smartphone photos of fresh arrivals and publish the weekly update on Google Maps.",
      primaryLink: { label: "🔗 Open GBP", url: "https://business.google.com" },
      dynamicCopyType: "weekly_fresh_post",
      copyLabel: "📋 1-Click Copy Post Text",
      status: "pending",
      snoozedUntil: 0,
      lastDoneDate: ""
    },
    {
      id: "qb-sat-reviews",
      queue: "B",
      priority: "Recurring",
      scheduleLabel: "Every Saturday (6:30 PM) IST",
      scheduleRule: { days: ["Sat"], times: { Sat: "18:30" } },
      title: "Weekend Review Request & Reply Check",
      why: "Share the Google Review link with weekend customers and reply to new reviews within 48 hours.",
      primaryLink: { label: "🔗 Open GBP Reviews", url: "https://business.google.com" },
      status: "pending",
      snoozedUntil: 0,
      lastDoneDate: ""
    },
    {
      id: "qb-mon-5products",
      queue: "B",
      priority: "Recurring",
      scheduleLabel: "Every Monday (10:30 AM) IST",
      scheduleRule: { days: ["Mon"], times: { Mon: "10:30" } },
      title: "Add 5 Products to Google Business Profile",
      why: "Copy 5 items from campaign-kit/top-25-gbp-products.csv into GBP Products.",
      primaryLink: { label: "🔗 Open GBP Products", url: "https://business.google.com" },
      copyText: "Open campaign-kit/top-25-gbp-products.csv and add 5 products to Google Business Profile -> Products.",
      copyLabel: "📋 Copy Task Note",
      status: "pending",
      snoozedUntil: 0,
      lastDoneDate: ""
    },
    {
      id: "qb-monthly-photos-payroll",
      queue: "B",
      priority: "Recurring",
      scheduleLabel: "1st & 4th of Every Month (9:30 AM) IST",
      scheduleRule: { monthDays: [1, 4], time: "09:30" },
      title: "Monthly Shelf/Storefront Photos & Payroll/Rent Check",
      why: "Upload 3–5 fresh store photos to Google Maps and verify monthly rent & staff salary payouts.",
      primaryLink: { label: "🔗 Open GBP Photos", url: "https://business.google.com" },
      status: "pending",
      snoozedUntil: 0,
      lastDoneDate: ""
    }
  ];

  function loadState() {
    let saved = null;
    try {
      const raw = localStorage.getItem(LS_REMINDERS_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (e) {}

    const base = {
      queueA: DEFAULT_QUEUE_A.map(x => ({ ...x })),
      queueB: DEFAULT_QUEUE_B.map(x => ({ ...x })),
      custom: []
    };

    if (!saved) return base;

    const mergeList = (defaults, stored) => {
      const byId = new Map((stored || []).map(item => [item.id, item]));
      return defaults.map(def => {
        const s = byId.get(def.id);
        return s ? { ...def, status: s.status || "pending", snoozedUntil: s.snoozedUntil || 0, lastDoneDate: s.lastDoneDate || "" } : { ...def };
      });
    };

    return {
      queueA: mergeList(DEFAULT_QUEUE_A, saved.queueA),
      queueB: mergeList(DEFAULT_QUEUE_B, saved.queueB),
      custom: Array.isArray(saved.custom) ? saved.custom : []
    };
  }

  function saveState(state) {
    try {
      localStorage.setItem(LS_REMINDERS_KEY, JSON.stringify(state));
    } catch (e) {}
    try {
      if (typeof firebase !== "undefined" && firebase.database) {
        firebase.database().ref("shalom_ops/admin_reminders").set({
          queueA: state.queueA.map(i => ({ id: i.id, status: i.status, snoozedUntil: i.snoozedUntil })),
          queueB: state.queueB.map(i => ({ id: i.id, status: i.status, snoozedUntil: i.snoozedUntil, lastDoneDate: i.lastDoneDate || "" })),
          custom: state.custom,
          updatedAt: new Date().toISOString()
        }).catch(() => {});
      }
    } catch (e) {}
  }

  function getIST() {
    if (typeof ShalomAutomations !== "undefined" && ShalomAutomations.getISTParts) {
      return ShalomAutomations.getISTParts();
    }
    const now = new Date();
    return { weekday: "Fri", day: now.getDate(), totalMinutes: now.getHours() * 60 + now.getMinutes(), isoDate: now.toISOString().slice(0, 10) };
  }

  function isItemVisibleNow(item) {
    const nowMs = Date.now();
    if (item.snoozedUntil && item.snoozedUntil > nowMs) return false;
    if (item.queue === "A") return item.status !== "done";
    if (item.queue === "B") {
      const ist = getIST();
      if (item.lastDoneDate === ist.isoDate) return false;
      return true;
    }
    return item.status !== "done";
  }

  function isRecurringDueNow(item) {
    const ist = getIST();
    if (item.lastDoneDate === ist.isoDate) return false;
    const rule = item.scheduleRule;
    if (!rule) return false;
    if (rule.days && rule.days.includes(ist.weekday)) {
      const [h, m] = (rule.times[ist.weekday] || "09:30").split(":").map(Number);
      return ist.totalMinutes >= (h * 60 + m);
    }
    if (rule.monthDays && rule.monthDays.includes(ist.day)) {
      const [h, m] = (rule.time || "09:30").split(":").map(Number);
      return ist.totalMinutes >= (h * 60 + m);
    }
    return false;
  }

  function getAllItems(state) {
    return [...state.queueA, ...state.queueB, ...state.custom];
  }

  function getUrgentCount() {
    const state = loadState();
    const qaPending = state.queueA.filter(isItemVisibleNow).length;
    const qbDue = state.queueB.filter(i => isItemVisibleNow(i) && isRecurringDueNow(i)).length;
    const customPending = state.custom.filter(isItemVisibleNow).length;
    return qaPending + qbDue + customPending;
  }

  function updateTopBadge() {
    const count = getUrgentCount();
    const badge = document.getElementById("adminUrgentTopBadge");
    if (badge) {
      badge.textContent = count;
      badge.style.display = count > 0 ? "inline-flex" : "none";
    }
    const cardBadge = document.getElementById("adminUrgentCardCount");
    if (cardBadge) {
      cardBadge.textContent = count;
    }
  }

  function findItem(state, id) {
    return getAllItems(state).find(i => i.id === id);
  }

  function markDone(id) {
    const state = loadState();
    const item = findItem(state, id);
    if (!item) return;
    if (item.queue === "B") {
      item.lastDoneDate = getIST().isoDate;
    } else {
      item.status = "done";
    }
    item.snoozedUntil = 0;
    saveState(state);
    render();
  }

  function restoreItem(id) {
    const state = loadState();
    const item = findItem(state, id);
    if (!item) return;
    item.status = "pending";
    item.lastDoneDate = "";
    item.snoozedUntil = 0;
    saveState(state);
    render();
  }

  function snoozeItem(id, mode) {
    const state = loadState();
    const item = findItem(state, id);
    if (!item) return;
    const now = new Date();
    if (mode === "2h") {
      item.snoozedUntil = now.getTime() + 2 * 60 * 60 * 1000;
    } else {
      // Tomorrow 9:30 AM local
      const tmr = new Date(now);
      tmr.setDate(tmr.getDate() + 1);
      tmr.setHours(9, 30, 0, 0);
      item.snoozedUntil = tmr.getTime();
    }
    saveState(state);
    render();
  }

  function addCustomReminder(title, priority, dueLabel) {
    const clean = (title || "").trim();
    if (!clean) return;
    const state = loadState();
    state.custom.unshift({
      id: "cust-" + Date.now(),
      queue: "CUSTOM",
      priority: priority || "High Priority",
      scheduleLabel: dueLabel || "Custom Admin Task",
      title: clean,
      why: "Custom reminder added by Admin.",
      status: "pending",
      snoozedUntil: 0
    });
    saveState(state);
    render();
  }

  function deleteCustomReminder(id) {
    const state = loadState();
    state.custom = state.custom.filter(i => i.id !== id);
    saveState(state);
    render();
  }

  function copyItemText(id) {
    const state = loadState();
    const item = findItem(state, id);
    if (!item) return;
    let txt = item.copyText || "";
    if (item.dynamicCopyType === "weekly_fresh_post" && typeof ShalomAutomations !== "undefined") {
      txt = ShalomAutomations.generateWeeklyFreshPost();
    }
    if (!txt) return;
    navigator.clipboard.writeText(txt).then(() => {
      alert("Copied to clipboard!");
    }).catch(() => {
      prompt("Copy text:", txt);
    });
  }

  function sendReminderToWhatsApp(id) {
    const state = loadState();
    const item = findItem(state, id);
    if (!item) return;
    const msg =
      `🔔 *SHALOM ADMIN REMINDER [${item.priority}]*\n` +
      `*Task:* ${item.title}\n` +
      (item.scheduleLabel ? `*Schedule:* ${item.scheduleLabel}\n` : "") +
      `*Details:* ${item.why}\n` +
      `Store: https://store.shalomconnect.in`;
    window.open(`https://wa.me/${ADMIN_WA}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  function toggleBrowserAlerts() {
    if (!("Notification" in window)) {
      alert("This browser does not support desktop notifications.");
      return;
    }
    Notification.requestPermission().then(perm => {
      try {
        localStorage.setItem(LS_BROWSER_ALERTS_KEY, perm === "granted" ? "1" : "0");
      } catch (e) {}
      if (perm === "granted") {
        new Notification("Shalom Admin Alerts Enabled", {
          body: "You will receive browser alerts for due Queue A & Queue B tasks."
        });
      }
      render();
    });
  }

  function jumpToReviewInput() {
    const el = document.getElementById("adminGoogleReviewInput");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus();
      el.style.boxShadow = "0 0 0 3px #fbbf24";
      setTimeout(() => { el.style.boxShadow = ""; }, 2200);
    }
  }

  function esc(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function renderCardHTML(item, isDueNow) {
    const isDone = item.queue === "B" ? (item.lastDoneDate === getIST().isoDate) : (item.status === "done");
    const isSnoozed = item.snoozedUntil && item.snoozedUntil > Date.now();
    const priColor = item.priority === "Urgent" ? "#ef4444" : item.priority === "High Priority" ? "#f59e0b" : "#38bdf8";

    return `
      <div style="background: rgba(15, 23, 42, 0.72); border: 1px solid ${isDone ? 'rgba(52,211,153,0.35)' : isDueNow ? '#f59e0b' : 'rgba(212,175,55,0.28)'}; border-radius: 14px; padding: 14px; opacity: ${isDone ? '0.68' : '1'};">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;">
              <span style="background:${priColor};color:#03140e;font-size:0.7rem;font-weight:800;padding:2px 8px;border-radius:999px;">${esc(item.priority)}</span>
              ${item.scheduleLabel ? `<span style="font-size:0.74rem;color:#fcd34d;font-weight:700;">🕒 ${esc(item.scheduleLabel)}</span>` : ''}
              ${isDueNow && !isDone ? `<span style="background:#ef4444;color:#fff;font-size:0.68rem;font-weight:800;padding:2px 7px;border-radius:999px;">DUE NOW</span>` : ''}
              ${isSnoozed ? `<span style="font-size:0.72rem;color:#94a3b8;">💤 Snoozed</span>` : ''}
              ${isDone ? `<span style="font-size:0.72rem;color:#34d399;font-weight:700;">✓ Done</span>` : ''}
            </div>
            <div style="font-weight:800;font-size:0.95rem;color:#fff;margin-bottom:4px;">${esc(item.title)}</div>
            <div style="font-size:0.8rem;color:#cbd5e1;line-height:1.45;">${esc(item.why)}</div>
            ${Array.isArray(item.checklist) ? `
              <ul style="margin:6px 0 0 16px;font-size:0.76rem;color:#a7f3d0;line-height:1.5;">
                ${item.checklist.map(c => `<li>${esc(c)}</li>`).join("")}
              </ul>
            ` : ''}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            ${item.primaryLink ? `<a href="${esc(item.primaryLink.url)}" target="_blank" rel="noopener noreferrer" class="hero-btn primary" style="padding:6px 10px;font-size:0.76rem;text-decoration:none;">${esc(item.primaryLink.label)}</a>` : ''}
            ${(item.copyText || item.dynamicCopyType) ? `<button type="button" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAdminReminders.copyItemText('${esc(item.id)}')">${esc(item.copyLabel || '📋 Copy')}</button>` : ''}
            ${item.jumpToInputId ? `<button type="button" class="hero-btn primary" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAdminReminders.jumpToReviewInput()">${esc(item.jumpLabel)}</button>` : ''}
            <button type="button" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;background:#16a34a;color:#fff;border-color:#16a34a;" onclick="ShalomAdminReminders.sendReminderToWhatsApp('${esc(item.id)}')">💬 Send to My WhatsApp</button>
            ${!isDone ? `
              <button type="button" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAdminReminders.markDone('${esc(item.id)}')">✓ Mark Done</button>
              <button type="button" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAdminReminders.snoozeItem('${esc(item.id)}','2h')">⏰ 2h</button>
              <button type="button" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAdminReminders.snoozeItem('${esc(item.id)}','tomorrow')">🌙 Tomorrow</button>
            ` : `
              <button type="button" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAdminReminders.restoreItem('${esc(item.id)}')">↩ Reopen</button>
            `}
            ${item.queue === "CUSTOM" ? `<button type="button" class="hero-btn" style="padding:6px 9px;font-size:0.76rem;color:#fca5a5;" onclick="ShalomAdminReminders.deleteCustomReminder('${esc(item.id)}')">🗑️</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    updateTopBadge();
    const host = document.getElementById("adminUrgentCenterHost");
    if (!host) return;

    const state = loadState();
    const curOverride = (typeof ShalomAutomations !== "undefined") ? ShalomAutomations.getOverride() : "auto";
    const curReviewUrl = (typeof ShalomAutomations !== "undefined") ? ShalomAutomations.getGoogleReviewUrl() : "";
    const freshPostText = (typeof ShalomAutomations !== "undefined") ? ShalomAutomations.generateWeeklyFreshPost() : "";
    const notifGranted = ("Notification" in window) && Notification.permission === "granted";

    // Pinned Queue A: pending/uncompleted first, completed collapsed/after
    const qaSorted = [...state.queueA].sort((a, b) => (a.status === "done") - (b.status === "done"));

    host.innerHTML = `
      <div class="erp-card" style="border: 1.5px solid rgba(212, 175, 55, 0.5); background: linear-gradient(160deg, rgba(6,40,30,0.95), rgba(3,20,14,0.98)); margin-bottom: 20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
          <div>
            <h3 class="erp-card-title" style="margin-bottom:4px;color:#f4df91;">🚨 Admin Urgent Human Interference &amp; Reminder Center</h3>
            <p style="font-size:0.8rem;color:#a7f3d0;margin:0;">Admin-only action queues (hidden from counter staff). Synced with Firebase &amp; localStorage.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="hero-btn ${notifGranted ? 'primary' : ''}" style="padding:7px 12px;font-size:0.78rem;" onclick="ShalomAdminReminders.toggleBrowserAlerts()">
              ${notifGranted ? '🔔 Browser Alerts ON' : '🔕 Enable Browser Alerts'}
            </button>
          </div>
        </div>

        <!-- Admin Automations & Settings Bar -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:18px;padding:14px;border-radius:14px;background:rgba(255,255,255,0.05);border:1px solid rgba(212,175,55,0.25);">
          <div>
            <div style="font-size:0.78rem;font-weight:800;color:#f4df91;margin-bottom:6px;">🕒 Store Hours Manual Override (IST Auto-Switch)</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="hero-btn ${curOverride === 'auto' ? 'primary' : ''}" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAutomations.setOverride('auto');ShalomAdminReminders.render();">Auto (Mon–Sat 10–8:30)</button>
              <button type="button" class="hero-btn ${curOverride === 'force_open' ? 'primary' : ''}" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAutomations.setOverride('force_open');ShalomAdminReminders.render();">Force Open</button>
              <button type="button" class="hero-btn ${curOverride === 'force_closed' ? 'primary' : ''}" style="padding:6px 10px;font-size:0.76rem;" onclick="ShalomAutomations.setOverride('force_closed');ShalomAdminReminders.render();">Force Closed</button>
            </div>
          </div>

          <div>
            <div style="font-size:0.78rem;font-weight:800;color:#f4df91;margin-bottom:6px;">⭐ Google Review Link (Auto-Added to WhatsApp Bills)</div>
            <div style="display:flex;gap:6px;">
              <input id="adminGoogleReviewInput" type="url" class="auth-input" style="padding:7px 10px;font-size:0.8rem;flex:1;" placeholder="https://g.page/r/..." value="${esc(curReviewUrl)}">
              <button type="button" class="hero-btn primary" style="padding:7px 12px;font-size:0.78rem;" onclick="ShalomAutomations.setGoogleReviewUrl(document.getElementById('adminGoogleReviewInput').value);alert('Google Review link saved! All WhatsApp bills will now include it.');ShalomAdminReminders.render();">Save</button>
            </div>
          </div>

          <div>
            <div style="font-size:0.78rem;font-weight:800;color:#f4df91;margin-bottom:6px;">🐟 Auto-Generated Weekly Fresh Post (Thu/Fri)</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="hero-btn primary" style="padding:6px 10px;font-size:0.76rem;" onclick="navigator.clipboard.writeText(ShalomAutomations.generateWeeklyFreshPost()).then(()=>alert('Weekly fresh-arrival post copied!'))">📋 Copy Weekly GBP Post</button>
              <a href="https://wa.me/${ADMIN_WA}?text=${encodeURIComponent(freshPostText)}" target="_blank" rel="noopener noreferrer" class="hero-btn" style="padding:6px 10px;font-size:0.76rem;text-decoration:none;background:#16a34a;color:#fff;">💬 Preview on WhatsApp</a>
            </div>
          </div>
        </div>

        <!-- Queue A -->
        <div style="margin-bottom:18px;">
          <h4 style="font-size:0.9rem;color:#fca5a5;font-weight:800;margin-bottom:10px;">📌 Queue A: Urgent One-Time Human Setups (Pinned Until Completed)</h4>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${qaSorted.map(item => renderCardHTML(item, item.status !== "done")).join("")}
          </div>
        </div>

        <!-- Queue B -->
        <div style="margin-bottom:18px;">
          <h4 style="font-size:0.9rem;color:#fcd34d;font-weight:800;margin-bottom:10px;">🔁 Queue B: Recurring Human-Only Reminders (Asia/Kolkata IST)</h4>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${state.queueB.map(item => renderCardHTML(item, isRecurringDueNow(item))).join("")}
          </div>
        </div>

        <!-- Custom Reminders -->
        <div>
          <h4 style="font-size:0.9rem;color:#a7f3d0;font-weight:800;margin-bottom:8px;">➕ Custom Admin Reminders</h4>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <input id="customRemTitleInput" type="text" class="auth-input" style="padding:8px 10px;font-size:0.82rem;flex:2;min-width:200px;" placeholder="Add custom reminder (e.g. Call Kerala fish supplier)...">
            <select id="customRemPriorityInput" class="auth-input" style="padding:8px 10px;font-size:0.82rem;">
              <option value="Urgent">Urgent</option>
              <option value="High Priority">High Priority</option>
              <option value="Medium Priority">Medium Priority</option>
            </select>
            <button type="button" class="hero-btn primary" style="padding:8px 14px;font-size:0.82rem;" onclick="const i=document.getElementById('customRemTitleInput');ShalomAdminReminders.addCustomReminder(i.value,document.getElementById('customRemPriorityInput').value);i.value='';">+ Add Reminder</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${state.custom.map(item => renderCardHTML(item, item.status !== "done")).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function init() {
    render();
    try {
      if (typeof firebase !== "undefined" && firebase.database) {
        firebase.database().ref("shalom_ops/admin_reminders").on("value", snap => {
          const val = snap.val();
          if (!val) return;
          const current = loadState();
          const applyCloud = (list, cloudList) => {
            if (!Array.isArray(cloudList)) return;
            const byId = new Map(cloudList.map(c => [c.id, c]));
            list.forEach(item => {
              const c = byId.get(item.id);
              if (c) {
                item.status = c.status || item.status;
                item.snoozedUntil = c.snoozedUntil || 0;
                if (c.lastDoneDate) item.lastDoneDate = c.lastDoneDate;
              }
            });
          };
          applyCloud(current.queueA, val.queueA);
          applyCloud(current.queueB, val.queueB);
          if (Array.isArray(val.custom)) current.custom = val.custom;
          try { localStorage.setItem(LS_REMINDERS_KEY, JSON.stringify(current)); } catch (e) {}
          render();
        });
      }
    } catch (e) {}
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }

  global.ShalomAdminReminders = {
    render,
    markDone,
    restoreItem,
    snoozeItem,
    addCustomReminder,
    deleteCustomReminder,
    copyItemText,
    sendReminderToWhatsApp,
    toggleBrowserAlerts,
    jumpToReviewInput,
    getUrgentCount
  };
})(window);
