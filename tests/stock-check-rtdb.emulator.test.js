const assert = require("node:assert/strict");

const projectId = process.env.GCLOUD_PROJECT || "demo-shalom-stockcheck";
const namespace = process.env.RTDB_EMULATOR_NAMESPACE || `${projectId}-default-rtdb`;
const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST || "127.0.0.1:9000";
if (!projectId.startsWith("demo-") || !/^(?:127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)) {
  throw new Error("Stock Check rules tests must use a demo-* project and a loopback Database Emulator.");
}
const admin = {
  uid: "stock-check-admin",
  claims: { email: "johnjoyraj@gmail.com", email_verified: true }
};
const staff = {
  uid: "stock-check-staff",
  claims: { email: "worker@example.com", email_verified: true }
};
const testId = `emulator-${Date.now()}`;

function databaseUrl(path, identity) {
  const params = new URLSearchParams({ ns: namespace });
  if (identity) {
    const now = Math.floor(Date.now() / 1000);
    const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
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
  const normalizedPath = String(path || "").replace(/^\/+/, "");
  return `http://${host}/${normalizedPath}.json?${params}`;
}

async function request(method, path, identity, body) {
  const response = await fetch(databaseUrl(path, identity), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: response.ok, status: response.status, data };
}

async function allowed(method, path, identity, body) {
  const result = await request(method, path, identity, body);
  assert.equal(result.ok, true, `${method} ${path} should succeed (${result.status}): ${JSON.stringify(result.data)}`);
  return result.data;
}

async function denied(method, path, identity, body) {
  const result = await request(method, path, identity, body);
  assert.equal(result.ok, false, `${method} ${path} should be denied`);
}

function pendingRecord(productId, currentStock, currentStockUpdatedAt, actualStock, id, actualMrp = 10) {
  return {
    productId,
    productName: productId,
    barcode: productId,
    currentStock,
    currentStockUpdatedAt,
    actualStock,
    currentMrp: 10,
    actualMrp,
    status: "pending",
    submittedBy: "Emulator Staff",
    submittedByUid: staff.uid,
    submittedByEmail: staff.claims.email,
    timestamp: new Date().toISOString(),
    testId: id
  };
}

function approvalUpdates(recordId, record, newStock, movementId) {
  const approvedAt = new Date().toISOString();
  const movement = {
    id: movementId,
    timestamp: approvedAt,
    date: approvedAt.slice(0, 10),
    type: "ADJUSTMENT",
    productId: record.productId,
    qtyDelta: newStock - record.currentStock,
    prevStock: record.currentStock,
    newStock,
    reason: "Emulator approval test"
  };
  return {
    [`stock/${record.productId}`]: {
      productId: record.productId,
      stock: newStock,
      updatedAt: approvedAt,
      stockCheckId: recordId
    },
    [`cost_overrides/${record.productId}`]: {
      productId: record.productId,
      mrpRate: record.actualMrp,
      updatedAt: approvedAt
    },
    [`stock_movements/${movementId}`]: movement,
    [`stock_check/${recordId}`]: {
      ...record,
      status: "approved",
      approvedAt,
      approvedBy: admin.claims.email,
      stockMovementId: movementId
    }
  };
}

async function run() {
  const staffKey = staff.claims.email.replace(/\./g, ",");
  await allowed("PUT", `approved_staff/${staffKey}`, admin, {
    email: staff.claims.email,
    active: true,
    canEditMrp: false
  });

  // MRP permission & purchase-price protection checks
  await denied("PUT", `stock_check/${testId}-mrp-denied`, staff,
    pendingRecord(`${testId}-mrp-denied-product`, 4, "", 5, testId, 12));
  await denied("GET", "cost_overrides", staff);
  console.log("PASS ordinary staff cannot alter MRP or read purchase prices/cost_overrides");

  // Draft isolation checks
  const otherStaff = { uid: "other-staff-uid", claims: { email: "other@example.com", email_verified: true } };
  await allowed("PUT", `approved_staff/${otherStaff.claims.email.replace(/\./g, ",")}`, admin, {
    email: otherStaff.claims.email,
    active: true,
    canEditMrp: false
  });
  await allowed("PUT", `stock_check_drafts/${staff.uid}`, staff, {
    staffUid: staff.uid,
    updatedAt: new Date().toISOString(),
    rows: [{ productId: "ks-1", actualStock: 3 }]
  });
  assert.equal((await allowed("GET", `stock_check_drafts/${staff.uid}`, staff)).rows[0].actualStock, 3);
  await denied("GET", `stock_check_drafts/${staff.uid}`, otherStaff);
  await denied("PUT", `stock_check_drafts/${staff.uid}`, otherStaff, { rows: [] });
  console.log("PASS staff drafts are isolated per UID");

  // Grant canEditMrp for approval MRP test
  await allowed("PATCH", `approved_staff/${staffKey}`, admin, { canEditMrp: true });

  const submissionId = `${testId}-submission`;
  const submission = pendingRecord(`${testId}-submission-product`, 4, "", 5, submissionId);
  await allowed("PUT", `stock_check/${submissionId}`, staff, submission);
  await denied("PUT", `stock/${testId}-staff-stock-write`, staff, {
    productId: `${testId}-staff-stock-write`,
    stock: 5
  });
  await denied("PATCH", `stock_check/${submissionId}`, staff, {
    status: "approved",
    approvedAt: new Date().toISOString(),
    approvedBy: staff.claims.email,
    stockMovementId: `${testId}-unauthorized-movement`
  });
  assert.equal((await allowed("GET", `stock_check/${submissionId}`, admin)).status, "pending");
  console.log("PASS authorized staff can submit pending records but cannot write stock or approve");

  const unauthorized = { uid: "unauthorized-user", claims: { email: "outsider@example.com", email_verified: true } };
  await denied("PUT", `stock_check/${testId}-unauthorized`, unauthorized,
    pendingRecord(`${testId}-unauthorized-product`, 0, "", 2, testId));
  console.log("PASS unauthorized user is denied");

  const bulkProductA = `${testId}-bulk-a`;
  const bulkProductB = `${testId}-bulk-b`;
  await allowed("PATCH", "stock", admin, {
    [bulkProductA]: 7,
    [bulkProductB]: { productId: bulkProductB, stock: 8, updatedAt: new Date().toISOString() }
  });
  assert.equal(await allowed("GET", `stock/${bulkProductA}`, admin), 7);
  assert.equal((await allowed("GET", `stock/${bulkProductB}`, admin)).stock, 8);
  console.log("PASS existing administrator bulk stock writes remain allowed");

  const legacyRecordId = `${testId}-legacy-numeric`;
  const legacyRecord = pendingRecord(bulkProductA, 7, "", 8, legacyRecordId);
  await allowed("PUT", `stock_check/${legacyRecordId}`, staff, legacyRecord);
  await allowed("PATCH", "", admin, approvalUpdates(
    legacyRecordId,
    legacyRecord,
    8,
    `${testId}-legacy-numeric-movement`
  ));
  assert.equal((await allowed("GET", `stock/${bulkProductA}`, admin)).stock, 8);
  console.log("PASS approval supports existing numeric stock values");

  const approvalProduct = `${testId}-approval-product`;
  const approvalRecordId = `${testId}-approval`;
  const approvalRecord = pendingRecord(approvalProduct, 6, "seed-v1", 9, approvalRecordId, 12);
  await allowed("PUT", `stock/${approvalProduct}`, admin, {
    productId: approvalProduct,
    stock: 6,
    updatedAt: "seed-v1"
  });
  await allowed("PUT", `stock_check/${approvalRecordId}`, staff, approvalRecord);
  const movementId = `${testId}-approval-movement`;
  await allowed("PATCH", "", admin, approvalUpdates(approvalRecordId, approvalRecord, 9, movementId));
  const [approved, stock, cost, movement] = await Promise.all([
    allowed("GET", `stock_check/${approvalRecordId}`, admin),
    allowed("GET", `stock/${approvalProduct}`, admin),
    allowed("GET", `cost_overrides/${approvalProduct}`, admin),
    allowed("GET", `stock_movements/${movementId}`, admin)
  ]);
  assert.equal(approved.status, "approved");
  assert.equal(stock.stock, 9);
  assert.equal(stock.stockCheckId, approvalRecordId);
  assert.equal(cost.mrpRate, 12);
  assert.equal(movement.newStock, 9);
  console.log("PASS admin approval atomically updates stock, MRP, movement, and status");

  const rejectionProduct = `${testId}-rejection-product`;
  const rejectionId = `${testId}-rejection`;
  const rejectionRecord = pendingRecord(rejectionProduct, 7, "reject-v1", 3, rejectionId);
  const initialStock = { productId: rejectionProduct, stock: 7, updatedAt: "reject-v1" };
  const initialCost = { productId: rejectionProduct, mrpRate: 10, updatedAt: "reject-cost-v1" };
  await allowed("PUT", `stock/${rejectionProduct}`, admin, initialStock);
  await allowed("PUT", `cost_overrides/${rejectionProduct}`, admin, initialCost);
  await allowed("PUT", `stock_check/${rejectionId}`, staff, rejectionRecord);
  await allowed("PATCH", `stock_check/${rejectionId}`, admin, {
    status: "rejected",
    rejectedAt: new Date().toISOString(),
    rejectedBy: admin.claims.email
  });
  assert.deepEqual(await allowed("GET", `stock/${rejectionProduct}`, admin), initialStock);
  assert.deepEqual(await allowed("GET", `cost_overrides/${rejectionProduct}`, admin), initialCost);
  assert.equal(await allowed("GET", `stock_movements/${testId}-rejection-movement`, admin), null);
  assert.equal((await allowed("GET", `stock_check/${rejectionId}`, admin)).status, "rejected");
  console.log("PASS rejection leaves stock, MRP, and movement history unchanged");

  const concurrentProduct = `${testId}-concurrent-product`;
  const concurrentRecords = [
    { id: `${testId}-concurrent-a`, qty: 13 },
    { id: `${testId}-concurrent-b`, qty: 17 }
  ];
  await allowed("PUT", `stock/${concurrentProduct}`, admin, {
    productId: concurrentProduct,
    stock: 10,
    updatedAt: "concurrent-v1"
  });
  for (const item of concurrentRecords) {
    item.record = pendingRecord(concurrentProduct, 10, "concurrent-v1", item.qty, item.id);
    await allowed("PUT", `stock_check/${item.id}`, staff, item.record);
  }
  const writes = await Promise.all(concurrentRecords.map(item => request(
    "PATCH",
    "",
    admin,
    approvalUpdates(item.id, item.record, item.qty, `${item.id}-movement`)
  )));
  assert.equal(writes.filter(result => result.ok).length, 1, "exactly one same-product approval must commit");
  const [finalStock, finalRecords, finalMovements] = await Promise.all([
    allowed("GET", `stock/${concurrentProduct}`, admin),
    Promise.all(concurrentRecords.map(item => allowed("GET", `stock_check/${item.id}`, admin))),
    Promise.all(concurrentRecords.map(item => allowed("GET", `stock_movements/${item.id}-movement`, admin)))
  ]);
  const winningIndex = writes.findIndex(result => result.ok);
  assert.equal(finalStock.stockCheckId, concurrentRecords[winningIndex].id);
  assert.equal(finalRecords[winningIndex].status, "approved");
  assert.equal(finalRecords[1 - winningIndex].status, "pending");
  assert.equal(finalMovements.filter(Boolean).length, 1);
  console.log("PASS concurrent approvals for one product cannot overwrite the first commit");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
