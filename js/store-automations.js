/**
 * Shalom Kerala Stores — Self-Running Storefront & Billing Automations
 * 1. Automatic Asia/Kolkata (IST) Open/Closed & Sunday Urgent Call Switch
 * 2. Admin Manual Holiday / Special-Opening Override (localStorage + Firebase)
 * 3. Automatic WhatsApp Bill Footer + Google Review Link Collector
 * 4. Auto-Generated Weekly Google Post & 7-Day Bulk Order Lead-Time Alert
 */
(function (global) {
  const LS_OVERRIDE_KEY = "shalom_store_hours_override"; // 'auto' | 'force_open' | 'force_closed'
  const LS_REVIEW_URL_KEY = "shalom_google_review_url";
  const STORE_URL = "https://store.shalomconnect.in";
  const STORE_PHONE_DISPLAY = "+91 73793 25499";
  const STORE_PHONE_SHORT = "073793 25499";

  function getISTParts(date = new Date()) {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    const parts = {};
    fmt.formatToParts(date).forEach(p => {
      if (p.type !== "literal") parts[p.type] = p.value;
    });
    const hour = Number(parts.hour) % 24;
    const minute = Number(parts.minute);
    return {
      weekday: parts.weekday, // Sun, Mon, Tue, Wed, Thu, Fri, Sat
      day: Number(parts.day),
      month: Number(parts.month),
      year: Number(parts.year),
      hour,
      minute,
      totalMinutes: hour * 60 + minute,
      isoDate: `${parts.year}-${parts.month}-${parts.day}`
    };
  }

  function getOverride() {
    try {
      return localStorage.getItem(LS_OVERRIDE_KEY) || "auto";
    } catch (e) {
      return "auto";
    }
  }

  function setOverride(mode) {
    const valid = ["auto", "force_open", "force_closed"].includes(mode) ? mode : "auto";
    try {
      localStorage.setItem(LS_OVERRIDE_KEY, valid);
    } catch (e) {}
    syncSettingsToFirebase({ hoursOverride: valid });
    applyStoreStatusUI();
    return valid;
  }

  function getGoogleReviewUrl() {
    try {
      return (localStorage.getItem(LS_REVIEW_URL_KEY) || "").trim();
    } catch (e) {
      return "";
    }
  }

  function setGoogleReviewUrl(url) {
    const clean = (url || "").trim();
    try {
      localStorage.setItem(LS_REVIEW_URL_KEY, clean);
    } catch (e) {}
    syncSettingsToFirebase({ googleReviewUrl: clean });
    return clean;
  }

  function syncSettingsToFirebase(patch) {
    try {
      if (typeof firebase !== "undefined" && firebase.database) {
        firebase.database().ref("shalom_ops/store_settings").update({
          ...patch,
          updatedAt: new Date().toISOString()
        }).catch(() => {});
      }
    } catch (e) {}
  }

  function pullSettingsFromFirebase(onUpdate) {
    try {
      if (typeof firebase !== "undefined" && firebase.database) {
        firebase.database().ref("shalom_ops/store_settings").on("value", snap => {
          const val = snap.val();
          if (!val) return;
          try {
            if (val.hoursOverride) localStorage.setItem(LS_OVERRIDE_KEY, val.hoursOverride);
            if (typeof val.googleReviewUrl === "string") {
              localStorage.setItem(LS_REVIEW_URL_KEY, val.googleReviewUrl);
            }
          } catch (e) {}
          applyStoreStatusUI();
          if (typeof onUpdate === "function") onUpdate(val);
        });
      }
    } catch (e) {}
  }

  function evaluateStoreStatus(now = new Date()) {
    const ist = getISTParts(now);
    const override = getOverride();

    if (override === "force_open") {
      return {
        state: "open",
        isSunday: false,
        override,
        badgeText: "● Open Now (Special Opening) • 10:00 AM – 8:30 PM",
        shortText: "Open Now • 10:00 AM – 8:30 PM • No Afternoon Break",
        color: "green"
      };
    }

    if (override === "force_closed") {
      return {
        state: "closed",
        isSunday: ist.weekday === "Sun",
        override,
        badgeText: "● Closed Today (Admin Override) • Urgent Call: " + STORE_PHONE_DISPLAY,
        shortText: "Closed Now (Special Holiday) • Urgent Call Available",
        color: "amber"
      };
    }

    if (ist.weekday === "Sun") {
      return {
        state: "sunday_closed",
        isSunday: true,
        override,
        badgeText: "● Closed Today (Sunday) • Urgent Call: " + STORE_PHONE_DISPLAY,
        shortText: "Sunday Closed • Urgent Purchases by Phone Call",
        color: "sunday"
      };
    }

    // Mon–Sat: 10:00 (600) to 20:30 (1230)
    const isOpen = ist.totalMinutes >= 600 && ist.totalMinutes < 1230;
    if (isOpen) {
      return {
        state: "open",
        isSunday: false,
        override,
        badgeText: "● Open Now • 10:00 AM – 8:30 PM • No Afternoon Break",
        shortText: "Open Now • 10:00 AM – 8:30 PM • No Afternoon Break",
        color: "green"
      };
    }

    return {
      state: "closed",
      isSunday: false,
      override,
      badgeText: "● Closed Now • Opens at 10:00 AM",
      shortText: "Closed Now • Opens at 10:00 AM",
      color: "amber"
    };
  }

  function applyStoreStatusUI() {
    const status = evaluateStoreStatus();

    const pillIds = ["liveStoreStatusPill", "campaignLiveStatusPill"];
    pillIds.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = status.badgeText;
      el.classList.remove("status-pill-open", "status-pill-closed", "status-pill-sunday");
      if (status.color === "green") el.classList.add("status-pill-open");
      else if (status.color === "sunday") el.classList.add("status-pill-sunday");
      else el.classList.add("status-pill-closed");
    });

    const sundayBanner = document.getElementById("sundayUrgentBanner");
    if (sundayBanner) {
      sundayBanner.style.display = (status.isSunday || status.override === "force_closed") ? "flex" : "none";
    }
  }

  /**
   * Automatic WhatsApp Bill Footer + Google Review Link
   */
  function buildWhatsAppBillFooter() {
    const lines = [
      `🕒 *Store Hours:* Mon–Sat 10:00 AM – 8:30 PM | Sun Closed – Urgent Call: ${STORE_PHONE_SHORT}`,
      `🌐 *Order Online:* ${STORE_URL}`
    ];
    const reviewUrl = getGoogleReviewUrl();
    if (reviewUrl) {
      lines.push(`⭐ *Loved our service?* Please leave a quick Google review: ${reviewUrl}`);
    }
    return lines.join("\n");
  }

  /**
   * Auto-generate Thursday / Friday Fresh-Arrival Post from live catalog
   */
  function generateWeeklyFreshPost() {
    const products = (typeof SHALOM_PRODUCTS !== "undefined" && Array.isArray(SHALOM_PRODUCTS))
      ? SHALOM_PRODUCTS
      : [];
    const findSample = (kw) => products.find(p => (p.name || "").toUpperCase().includes(kw) && p.inStock !== false);

    const banana = findSample("BANANA") || findSample("PAZHAM");
    const fish = findSample("PRAWN") || findSample("FISH");
    const matta = findSample("MATTA") || findSample("PAVIZHAM");

    const priceBits = [];
    if (banana) priceBits.push(`${banana.name} (₹${banana.price})`);
    if (fish) priceBits.push(`${fish.name} (₹${fish.price})`);
    if (matta) priceBits.push(`${matta.name} (₹${matta.price})`);

    const featuredLine = priceBits.length
      ? `\nIn Stock Highlights: ${priceBits.join(" • ")}`
      : "";

    return (
      `🐟🍌 FRESH FRIDAY & SATURDAY ARRIVALS at Shalom Kerala Stores, Gorakhpur!\n\n` +
      `Fresh Sea Fish, Tapioca (Kappa), and Kerala Bananas (Nendran/Cheru Pazham) are arriving this weekend!${featuredLine}\n\n` +
      `🕒 Open Continuously Mon–Sat: 10:00 AM – 8:30 PM (No Afternoon Break)\n` +
      `⚠️ Bulk orders require 1 week advance notice.\n` +
      `📍 Opposite Chaturvedi Cancer Hospital, Medical College Road, Basharatpur, Gorakhpur – 273004\n` +
      `🛵 Free Store Pickup | Delivery: ₹50 (up to 5 km) / ₹100 (up to 10 km)\n` +
      `📞 Call / WhatsApp: +91 73793 25499 | 🌐 https://store.shalomconnect.in`
    );
  }

  function initStoreStatusAutoRefresh() {
    applyStoreStatusUI();
    pullSettingsFromFirebase();
    setInterval(applyStoreStatusUI, 60000);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initStoreStatusAutoRefresh);
    } else {
      initStoreStatusAutoRefresh();
    }
  }

  global.ShalomAutomations = {
    getISTParts,
    getOverride,
    setOverride,
    getGoogleReviewUrl,
    setGoogleReviewUrl,
    evaluateStoreStatus,
    applyStoreStatusUI,
    buildWhatsAppBillFooter,
    generateWeeklyFreshPost,
    pullSettingsFromFirebase
  };
})(window);
