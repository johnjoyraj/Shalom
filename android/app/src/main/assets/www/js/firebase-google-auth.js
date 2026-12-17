/**
 * Shalom Kerala Stores — 3-Tier Google Authentication Helper
 * Tier 1: Admin (johnjoyraj@gmail.com) — existing Admin auth preserved
 * Tier 2: Billing Staff (Max 3 approved emails in /approved_staff/{encoded_email})
 * Tier 3: Open Customer Sign-In / Sign-Up (/customers/{uid})
 */
(function (global) {
  const ADMIN_EMAIL = "johnjoyraj@gmail.com";
  const MAX_APPROVED_STAFF = 3;

  const toStaffKey = (email) => String(email || "").trim().toLowerCase().replace(/\./g, ",");

  function encodeEmailKey(email) {
    return toStaffKey(email);
  }

  function isAdminEmail(email) {
    return String(email || "").trim().toLowerCase() === ADMIN_EMAIL;
  }

  function getDb() {
    if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return null;
    try {
      return firebase.database();
    } catch (e) {
      return null;
    }
  }

  function getAuth() {
    if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length || !firebase.auth) return null;
    try {
      return firebase.auth();
    } catch (e) {
      return null;
    }
  }

  function isMobileOrInAppBrowser() {
    const ua = navigator.userAgent || "";
    return /FBAN|FBAV|Instagram|Line|WhatsApp|wv|WebView/i.test(ua);
  }

  /**
   * Sign in with Google using Firebase Auth (Popup with Redirect fallback)
   */
  async function signInWithGoogle() {
    const auth = getAuth();
    if (!auth) throw new Error("Firebase Authentication is not initialized.");

    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    } catch (e) {}

    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    if (isMobileOrInAppBrowser()) {
      await auth.signInWithRedirect(provider);
      return { redirected: true };
    }

    try {
      const result = await auth.signInWithPopup(provider);
      return { user: result.user, redirected: false };
    } catch (err) {
      const code = err && err.code ? err.code : "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment" ||
        code === "auth/cancelled-popup-request"
      ) {
        await auth.signInWithRedirect(provider);
        return { redirected: true };
      }
      throw err;
    }
  }

  async function consumeRedirectResult() {
    const auth = getAuth();
    if (!auth) return null;
    try {
      const res = await auth.getRedirectResult();
      return res && res.user ? res.user : null;
    } catch (e) {
      console.warn("[ShalomGoogleAuth] getRedirectResult warning:", e.message || e);
      return null;
    }
  }

  /**
   * Link Google Identity Services (GSI) ID token to Firebase Auth silently (non-blocking)
   */
  async function signInFirebaseWithGsiToken(idToken) {
    const auth = getAuth();
    if (!auth || !idToken) return null;
    try {
      await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      const cred = firebase.auth.GoogleAuthProvider.credential(idToken);
      const res = await auth.signInWithCredential(cred);
      return res.user;
    } catch (e) {
      console.warn("[ShalomGoogleAuth] Non-blocking GSI->Firebase link warning:", e.message || e);
      return null;
    }
  }

  // =========================================================================
  // TIER 2: BILLING STAFF APPROVAL (/approved_staff/{encoded_email})
  // =========================================================================

  async function listApprovedStaff() {
    const db = getDb();
    if (!db) return [];
    const snap = await db.ref("approved_staff").once("value");
    const val = snap.val() || {};
    return Object.entries(val).map(([key, entry]) => ({
      key,
      email: entry.email || key.replace(/,/g, "."),
      name: entry.name || "",
      active: entry.active !== false,
      canEditMrp: entry.canEditMrp === true,
      addedAt: entry.addedAt || ""
    }));
  }

  async function approveBillingStaff(email, name = "", options = {}) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("Please enter a valid Google/Gmail address.");
    }
    if (isAdminEmail(cleanEmail)) {
      throw new Error("Admin already has full Billing & Dashboard access.");
    }
    const db = getDb();
    if (!db) throw new Error("Firebase database not connected.");

    const existing = await listApprovedStaff();
    const activeCount = existing.filter(s => s.active).length;
    const key = encodeEmailKey(cleanEmail);
    const alreadyActive = existing.some(s => s.key === key && s.active);

    if (!alreadyActive && activeCount >= MAX_APPROVED_STAFF) {
      throw new Error(`Maximum ${MAX_APPROVED_STAFF} active billing staff emails allowed. Revoke one first.`);
    }

    const record = {
      email: cleanEmail,
      name: String(name || "").trim() || cleanEmail.split("@")[0],
      active: true,
      canEditMrp: Boolean(options && options.canEditMrp),
      addedAt: Date.now()
    };

    await db.ref(`approved_staff/${key}`).set(record);
    return { key, ...record };
  }

  async function toggleBillingStaffActive(encodedKeyOrEmail, nextActive) {
    const db = getDb();
    if (!db) throw new Error("Firebase database not connected.");
    const key = encodedKeyOrEmail.includes(",") ? encodedKeyOrEmail : toStaffKey(encodedKeyOrEmail);
    await db.ref(`approved_staff/${key}`).update({ active: Boolean(nextActive) });
    return true;
  }

  async function toggleBillingStaffMrpPermission(encodedKeyOrEmail, canEditMrp) {
    const db = getDb();
    if (!db) throw new Error("Firebase database not connected.");
    const key = encodedKeyOrEmail.includes(",") ? encodedKeyOrEmail : toStaffKey(encodedKeyOrEmail);
    await db.ref(`approved_staff/${key}`).update({ canEditMrp: Boolean(canEditMrp) });
    return true;
  }

  async function revokeBillingStaff(encodedKeyOrEmail) {
    const db = getDb();
    if (!db) throw new Error("Firebase database not connected.");
    const key = encodedKeyOrEmail.includes(",") ? encodedKeyOrEmail : encodeEmailKey(encodedKeyOrEmail);
    await db.ref(`approved_staff/${key}`).remove();
    return true;
  }

  async function checkBillingAccess(email) {
    const clean = String(email || "").trim().toLowerCase();
    if (!clean) return { allowed: false, role: null };
    if (isAdminEmail(clean)) {
      return { allowed: true, role: "Admin", name: "John Joy Raj", email: clean, canEditMrp: true };
    }
    const db = getDb();
    if (!db) return { allowed: false, role: null, canEditMrp: false };
    const key = encodeEmailKey(clean);
    const snap = await db.ref(`approved_staff/${key}`).once("value");
    const data = snap.val();
    if (data && data.active === true) {
      return {
        allowed: true,
        role: "Billing Staff",
        name: data.name || clean.split("@")[0],
        email: clean,
        canEditMrp: data.canEditMrp === true
      };
    }
    return { allowed: false, role: null, canEditMrp: false };
  }

  function watchBillingAccess(email, onStatusChange) {
    const clean = String(email || "").trim().toLowerCase();
    if (isAdminEmail(clean)) {
      return () => {};
    }
    const db = getDb();
    if (!db || !clean) return () => {};
    const key = encodeEmailKey(clean);
    const ref = db.ref(`approved_staff/${key}`);
    const handler = (snap) => {
      const data = snap.val();
      const allowed = Boolean(data && data.active === true);
      onStatusChange(allowed, data);
    };
    ref.on("value", handler);
    return () => ref.off("value", handler);
  }

  // =========================================================================
  // TIER 3: OPEN CUSTOMER PROFILE (/customers/{uid})
  // =========================================================================

  async function ensureCustomerProfile(user) {
    if (!user || !user.uid) return null;
    const db = getDb();
    const fallbackProfile = {
      uid: user.uid,
      name: user.displayName || (user.email ? user.email.split("@")[0] : "Customer"),
      email: user.email || "",
      photoURL: user.photoURL || "",
      phone: "",
      address: "",
      createdAt: new Date().toISOString()
    };

    if (!db) return fallbackProfile;
    const ref = db.ref(`customers/${user.uid}`);
    const snap = await ref.once("value");
    if (snap.exists()) {
      const existing = snap.val() || {};
      const merged = {
        ...fallbackProfile,
        ...existing,
        uid: user.uid,
        email: existing.email || fallbackProfile.email,
        photoURL: user.photoURL || existing.photoURL || ""
      };
      return merged;
    }

    await ref.set(fallbackProfile);
    return fallbackProfile;
  }

  async function updateCustomerProfile(uid, updates) {
    if (!uid) throw new Error("Missing customer UID.");
    const db = getDb();
    if (!db) throw new Error("Firebase database not connected.");
    const clean = {
      ...(updates.name !== undefined ? { name: String(updates.name).trim() } : {}),
      ...(updates.phone !== undefined ? { phone: String(updates.phone).replace(/\D/g, "").slice(-10) } : {}),
      ...(updates.address !== undefined ? { address: String(updates.address).trim() } : {}),
      updatedAt: new Date().toISOString()
    };
    await db.ref(`customers/${uid}`).update(clean);
    return clean;
  }

  global.ShalomGoogleAuth = {
    ADMIN_EMAIL,
    MAX_APPROVED_STAFF,
    toStaffKey,
    encodeEmailKey,
    isAdminEmail,
    signInWithGoogle,
    consumeRedirectResult,
    signInFirebaseWithGsiToken,
    listApprovedStaff,
    approveBillingStaff,
    toggleBillingStaffActive,
    toggleBillingStaffMrpPermission,
    revokeBillingStaff,
    checkBillingAccess,
    watchBillingAccess,
    ensureCustomerProfile,
    updateCustomerProfile
  };
})(window);
