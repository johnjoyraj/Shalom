const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const projectId = process.env.GCLOUD_PROJECT || "demo-shalom-stockcheck";
const namespace = process.env.RTDB_EMULATOR_NAMESPACE || `${projectId}-default-rtdb`;
const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST || "127.0.0.1:9000";

const admin = { uid: "admin-1", claims: { email: "johnjoyraj@gmail.com", email_verified: true } };
const staff = { uid: "staff-1", claims: { email: "worker@example.com", email_verified: true } };
const customer = { uid: "cust-1", claims: { email: "cust@example.com", email_verified: true } };

function databaseUrl(path, identity) {
  const params = new URLSearchParams({ ns: namespace });
  if (identity) {
    const now = Math.floor(Date.now() / 1000);
    const encode = v => Buffer.from(JSON.stringify(v)).toString("base64url");
    const token = `${encode({ alg: "none", typ: "JWT" })}.${encode({
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      auth_time: now,
      iat: now,
      exp: now + 3600,
      sub: identity.uid,
      user_id: identity.uid,
      firebase: { sign_in_provider: "google.com", identities: {} },
      ...identity.claims
    })}.`;
    params.set("auth", token);
  }
  return `http://${host}/${String(path || "").replace(/^\/+/, "")}.json?${params}`;
}

async function req(method, path, identity, body) {
  const r = await fetch(databaseUrl(path, identity), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: r.ok, status: r.status, data };
}

async function run() {
  // 1. Seed approved staff as admin
  let res = await req("PUT", "approved_staff/worker@example,com", admin, {
    email: "worker@example.com",
    name: "Worker",
    active: true
  });
  assert.equal(res.ok, true, "Admin should seed approved_staff");

  // 2. Guest checkout order creation (unauthenticated, create-only, PENDING)
  const guestOrderId = "SKS-GKP-990001";
  const guestOrder = {
    orderId: guestOrderId,
    status: "PENDING",
    submittedAt: new Date().toISOString(),
    customer: { name: "Test Guest", phone: "9876543210" },
    items: [{ id: "ks-1", name: "1000W Hair Dryer", unitPrice: 225, quantity: 1 }],
    totals: { subtotal: 225, deliveryFee: 0, gst: 0, grandTotal: 225 }
  };
  res = await req("PUT", `orders/${guestOrderId}`, null, guestOrder);
  assert.equal(res.ok, true, `Guest should create PENDING order (${res.status}): ${JSON.stringify(res.data)}`);

  // 3. Guest CANNOT read /orders or /orders/{id}
  res = await req("GET", "orders", null);
  assert.equal(res.ok, false, "Guest must NOT read /orders");
  res = await req("GET", `orders/${guestOrderId}`, null);
  assert.equal(res.ok, false, "Guest must NOT read /orders/{id}");

  // 4. Guest CANNOT overwrite existing order or forge CONFIRMED status
  res = await req("PUT", `orders/${guestOrderId}`, null, { ...guestOrder, status: "CONFIRMED" });
  assert.equal(res.ok, false, "Guest must NOT overwrite existing order");
  res = await req("PUT", "orders/SKS-GKP-990002", null, { ...guestOrder, orderId: "SKS-GKP-990002", status: "CONFIRMED" });
  assert.equal(res.ok, false, "Guest must NOT create CONFIRMED order");

  // 5. Authenticated customer can create and read own order
  const custOrderId = "SKS-GKP-990003";
  res = await req("PUT", `orders/${custOrderId}`, customer, {
    ...guestOrder,
    orderId: custOrderId,
    customerUid: customer.uid
  });
  assert.equal(res.ok, true, "Authenticated customer should create own order");
  res = await req("GET", `orders/${custOrderId}`, customer);
  assert.equal(res.ok, true, "Authenticated customer should read own order");

  // 6. Staff can read /orders and confirm guest order
  res = await req("GET", "orders", staff);
  assert.equal(res.ok, true, "Approved staff should read /orders");
  assert.ok(res.data && res.data[guestOrderId], "Staff should see guest order in /orders");

  res = await req("PATCH", `orders/${guestOrderId}`, staff, {
    status: "CONFIRMED",
    billNo: "BILL-TEST-01",
    confirmedAt: new Date().toISOString()
  });
  assert.equal(res.ok, true, "Staff should confirm guest order");

  // 7. Admin can read /orders and see confirmed order
  res = await req("GET", `orders/${guestOrderId}`, admin);
  assert.equal(res.ok, true, "Admin should read order");
  assert.equal(res.data.status, "CONFIRMED");

  // 8. Verify products.js barcode/sku integrity & uniqueness
  const prodCode = fs.readFileSync("E:\\MYWORKSPACE\\SHALOM\\js\\products.js", "utf8");
  const ctx = {};
  vm.runInNewContext(prodCode + "; this._P = SHALOM_PRODUCTS;", ctx);
  const P = ctx._P;
  assert.equal(P.length, 1383, "Must preserve all 1,383 products");
  const bSet = new Set();
  const sSet = new Set();
  for (const p of P) {
    assert.ok(p.sku, `Product ${p.id} missing sku`);
    assert.equal(sSet.has(p.sku), false, `Duplicate sku ${p.sku}`);
    sSet.add(p.sku);
    if (p.barcode) {
      assert.equal(bSet.has(p.barcode), false, `Duplicate barcode ${p.barcode}`);
      bSet.add(p.barcode);
    }
  }
  assert.equal(bSet.size, 830, "830 products with usable manufacturer barcodes");

  console.log("ALL_ORDER_AND_BARCODE_EMULATOR_TESTS_PASSED");
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
