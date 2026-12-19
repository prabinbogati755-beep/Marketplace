const base = process.env.BUYWISE_API_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
  let body = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }
  return { status: response.status, body };
}

async function login(email, password) {
  const result = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (result.status !== 200 || !result.body.token) throw new Error(`login failed ${email}`);
  return result.body.token;
}

function auth(token) {
  return (path, options = {}) =>
    request(path, {
      ...options,
      headers: { authorization: `Bearer ${token}`, ...(options.headers || {}) },
    });
}

async function main() {
  const customerToken = await login("customer@test.local", "CustomerTest!123");
  const sellerToken = await login("seller@test.local", "SellerTest!123");
  const adminToken = await login("admin@test.local", "AdminTest!123");
  const customer = auth(customerToken);
  const seller = auth(sellerToken);
  const admin = auth(adminToken);

  let result = await customer("/api/admin/overview");
  console.log(`customer admin denied=${result.status === 403}`);
  result = await seller("/api/admin/overview");
  console.log(`seller admin denied=${result.status === 403}`);

  result = await admin("/api/admin/sellers");
  console.log(`admin sellers status=${result.status}`);
  const sellerRecord = (Array.isArray(result.body) ? result.body : []).find((row) => row.store_name === "BuyWise Test Store");
  if (!sellerRecord) throw new Error("seed seller profile not found");

  result = await seller("/api/seller/me");
  console.log(`seller profile status=${result.status}`);
  result = await seller("/api/seller/products", {
    method: "POST",
    body: JSON.stringify({
      name: `Test 2D ${Date.now()}`,
      brand: "BuyWise Test",
      category_id: 1,
      price: 1000,
      stock: 10,
      short_description: "Local test 2D product",
      description: "Local test 2D product",
      images: ["https://example.test/test-2d.jpg"],
    }),
  });
  console.log(`2D create status=${result.status} pending=${result.body.status === "pending"}`);
  if (result.status !== 201) throw new Error("2D product create failed");
  const product2dId = result.body.id;

  result = await seller("/api/seller/products", {
    method: "POST",
    body: JSON.stringify({
      name: `Test 3D ${Date.now()}`,
      brand: "BuyWise Test",
      category_id: 1,
      price: 1200,
      stock: 5,
      short_description: "Local test 3D product",
      description: "Local test 3D product",
      model_3d: "https://example.test/test-model.glb",
      images: ["https://example.test/test-3d.jpg"],
    }),
  });
  console.log(`3D create status=${result.status} pending=${result.body.status === "pending"}`);

  result = await admin(`/api/admin/products/${product2dId}/moderate`, {
    method: "PATCH",
    body: JSON.stringify({ action: "approve" }),
  });
  console.log(`2D moderation status=${result.status}`);

  result = await seller(`/api/seller/products/${product2dId}`, {
    method: "PUT",
    body: JSON.stringify({ stock: 12, short_description: "Updated local test 2D product" }),
  });
  console.log(`own product edit status=${result.status}`);

  result = await seller("/api/seller/products/1", {
    method: "PUT",
    body: JSON.stringify({ name: "Unauthorized edit" }),
  });
  console.log(`other product denied=${result.status === 404 || result.status === 403}`);

  result = await admin(`/api/admin/sellers/${sellerRecord.id}/review`, {
    method: "PATCH",
    body: JSON.stringify({ action: "suspend" }),
  });
  console.log(`seller suspend status=${result.status}`);
  result = await admin(`/api/admin/sellers/${sellerRecord.id}/review`, {
    method: "PATCH",
    body: JSON.stringify({ action: "reactivate" }),
  });
  console.log(`seller reactivate status=${result.status}`);

  const categoryName = `Test Category ${Date.now()}`;
  result = await admin("/api/categories", {
    method: "POST",
    body: JSON.stringify({ name: categoryName, description: "Local API test category" }),
  });
  console.log(`category create status=${result.status}`);

  result = await admin("/api/admin/overview");
  console.log(`admin overview status=${result.status}`);
  result = await admin("/api/admin/logs");
  console.log(`admin logs status=${result.status}`);

  let addresses = await customer("/api/addresses");
  let addressId = (Array.isArray(addresses.body) ? addresses.body : []).find((row) => row.is_default)?.id ||
    (Array.isArray(addresses.body) ? addresses.body[0]?.id : null);
  if (!addressId) {
    addresses = await customer("/api/addresses", {
      method: "POST",
      body: JSON.stringify({
        label: "Test",
        receiver_name: "Test Customer",
        phone: "9800000000",
        address: "Kathmandu Test Address",
      }),
    });
    addressId = addresses.body.id;
  }
  await customer("/api/cart", { method: "DELETE" });
  result = await customer("/api/cart", {
    method: "POST",
    body: JSON.stringify({ product_id: product2dId, quantity: 1 }),
  });
  console.log(`seller product cart status=${result.status}`);
  const key = `seller-flow-${Date.now()}`;
  result = await customer("/api/orders", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify({
      address_id: addressId,
      payment_method: "cash_on_delivery",
      from_cart: true,
    }),
  });
  console.log(`seller order checkout status=${result.status}`);
  if (![200, 201].includes(result.status)) throw new Error("seller order checkout failed");

  result = await seller("/api/seller/orders");
  const orderItem = (Array.isArray(result.body) ? result.body : []).find((row) => row.product_id === product2dId);
  console.log(`seller only order item found=${!!orderItem}`);
  if (!orderItem) throw new Error("seller order item not found");
  for (const status of ["confirmed", "processing", "packed", "shipped", "delivered"]) {
    result = await seller(`/api/seller/orders/${orderItem.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    console.log(`seller item ${status} status=${result.status}`);
  }

  result = await seller("/api/seller/dashboard");
  console.log(`seller dashboard status=${result.status}`);
  result = await seller("/api/seller/payouts");
  console.log(`seller payouts status=${result.status}`);
  const financials = (await seller("/api/seller/dashboard")).body.financials;
  const payoutAmount = Math.min(1, Number(financials?.eligible_earnings || 0));
  if (payoutAmount > 0) {
    result = await seller("/api/seller/payouts", {
      method: "POST",
      body: JSON.stringify({
        amount: payoutAmount,
        payment_method: "Bank Transfer",
        account_details: "Local test settlement account",
      }),
    });
    console.log(`seller payout request status=${result.status}`);
  } else {
    console.log("seller payout request status=not_available");
  }

  result = await admin("/api/admin/payouts");
  const requestedPayout = (Array.isArray(result.body) ? result.body : []).find((row) => row.status === "requested");
  if (requestedPayout) {
    result = await admin(`/api/admin/payouts/${requestedPayout.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "completed",
        settlement_reference: "LOCAL-TEST-SETTLEMENT",
        settlement_date: "2026-12-19",
        admin_note: "Local test settlement",
      }),
    });
    console.log(`admin payout completed status=${result.status}`);
  } else {
    console.log("admin payout completed status=no_requested_payout");
  }

  result = await customer(`/api/wishlist/${product2dId}`, { method: "POST" });
  console.log(`wishlist add status=${result.status}`);
  result = await customer(`/api/wishlist/${product2dId}/move-to-cart`, { method: "POST" });
  console.log(`wishlist move cart status=${result.status}`);

  result = await customer(`/api/reviews/product/${product2dId}`, {
    method: "POST",
    body: JSON.stringify({ rating: 5, review_text: "Verified local test review." }),
  });
  console.log(`verified review status=${result.status}`);

  result = await customer("/api/reports", {
    method: "POST",
    body: JSON.stringify({
      target_type: "product",
      target_id: product2dId,
      reason: "Local product report test",
    }),
  });
  console.log(`product report status=${result.status}`);
  result = await customer("/api/reports", {
    method: "POST",
    body: JSON.stringify({
      target_type: "complaint",
      reason: "Local support complaint test",
      description: "Local support flow",
    }),
  });
  console.log(`complaint status=${result.status}`);
  result = await customer("/api/notifications");
  console.log(`notifications status=${result.status}`);

  for (const name of ["orders", "users", "products", "payouts", "activity", "sales"]) {
    const adminExport = await admin(`/api/admin/exports/${name}.csv`);
    console.log(`admin ${name} csv status=${adminExport.status}`);
    const customerExport = await customer(`/api/admin/exports/${name}.csv`);
    const sellerExport = await seller(`/api/admin/exports/${name}.csv`);
    console.log(`${name} exports denied customer=${customerExport.status === 403} seller=${sellerExport.status === 403}`);
  }
}

main().catch((err) => {
  console.error(`Seller/admin flow failed: ${err.message}`);
  process.exitCode = 1;
});
