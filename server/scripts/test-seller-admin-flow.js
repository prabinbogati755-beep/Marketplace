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

async function requestCsv(path, token) {
  const response = await fetch(base + path, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  return {
    status: response.status,
    contentType: response.headers.get("content-type") || "",
    hasBom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
    text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes),
  };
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
  const testImage = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'%3E%3Crect width='1' height='1' fill='%23fff'/%3E%3C/svg%3E";
  const customerToken = await login("customer@test.local", "CustomerTest!123");
  const sellerToken = await login("seller@test.local", "SellerTest!123");
  const adminToken = await login("admin@test.local", "AdminTest!123");
  const customer = auth(customerToken);
  const seller = auth(sellerToken);
  const admin = auth(adminToken);

  let result = await admin("/api/admin/overview");
  const countsPresent = Number.isInteger(result.body?.users?.total) &&
    Number.isInteger(result.body?.sellers?.total) &&
    Number.isInteger(result.body?.customers?.total);
  console.log(`admin live account counts status=${result.status} valid=${countsPresent}`);
  if (result.status !== 200 || !countsPresent) throw new Error("admin overview counts missing");

  result = await admin("/api/admin/users?paginated=1&search=customer%40test.local");
  const customerRecord = result.body.users?.[0];
  if (!customerRecord?.last_login_at) throw new Error("admin user last login missing");
  console.log(`admin user login timestamp present=${!!customerRecord.last_login_at}`);
  let statusResult = await admin(`/api/admin/users/${customerRecord.id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: "suspended" }),
  });
  console.log(`suspend without reason denied=${statusResult.status === 400}`);
  if (statusResult.status !== 400) throw new Error("user suspension accepted without reason");
  statusResult = await admin(`/api/admin/users/${customerRecord.id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: "suspended", reason: "Local status workflow test." }),
  });
  if (statusResult.status !== 200) throw new Error("customer suspension failed");
  result = await customer("/api/auth/me");
  const suspensionNoticeReachable =
    result.status === 200 &&
    result.body.user?.status === "suspended" &&
    result.body.user?.status_reason === "Local status workflow test.";
  console.log(`suspended account warning data available=${suspensionNoticeReachable}`);
  if (!suspensionNoticeReachable) throw new Error("suspended account warning data unavailable");
  result = await customer("/api/notifications");
  if (result.status !== 200) throw new Error("suspended account cannot read its warning notification");
  statusResult = await admin(`/api/admin/users/${customerRecord.id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: "active" }),
  });
  if (statusResult.status !== 200) throw new Error("customer reactivation failed");

  result = await customer("/api/admin/overview");
  console.log(`customer admin denied=${result.status === 403}`);
  result = await seller("/api/admin/overview");
  console.log(`seller admin denied=${result.status === 403}`);

  result = await admin("/api/admin/sellers");
  console.log(`admin sellers status=${result.status}`);
  const sellerRecord = (Array.isArray(result.body) ? result.body : []).find((row) => row.store_name === "BuyWise Test Store");
  if (!sellerRecord) throw new Error("seed seller profile not found");
  if (sellerRecord.status !== "approved") {
    result = await admin(`/api/admin/sellers/${sellerRecord.id}/review`, {
      method: "PATCH",
      body: JSON.stringify({ action: "approve" }),
    });
    if (result.status !== 200) throw new Error("could not approve local test seller");
  }

  result = await seller("/api/seller/me");
  console.log(`seller profile status=${result.status}`);
  const product2dName = `=Test 2D ${Date.now()}`;
  result = await seller("/api/seller/products", {
    method: "POST",
    body: JSON.stringify({
      submission_id: `seller-flow-2d-${Date.now()}`,
      name: product2dName,
      brand: "BuyWise Test",
      category_id: 1,
      price: 1000,
      stock: 10,
      short_description: "Local test 2D product",
      description: "Local test 2D product",
      images: [testImage],
    }),
  });
  console.log(`2D create status=${result.status} pending=${result.body.status === "pending"}`);
  if (result.status !== 201) throw new Error(`2D product create failed: ${result.body.message || result.status}`);
  const product2dId = result.body.id;

  result = await seller("/api/seller/products", {
    method: "POST",
    body: JSON.stringify({
      submission_id: `seller-flow-3d-${Date.now()}`,
      name: `Test 3D ${Date.now()}`,
      brand: "BuyWise Test",
      category_id: 1,
      price: 1200,
      stock: 5,
      short_description: "Local test 3D product",
      description: "Local test 3D product",
      request_3d: true,
      seller_note: "Local API test 3D request.",
      images: [testImage],
    }),
  });
  const product3dRequestId = result.body.request_3d_id;
  const requests3d = await admin("/api/admin/3d-requests");
  const request3dVisible = requests3d.status === 200 &&
    requests3d.body.some((requestItem) => requestItem.id === product3dRequestId);
  console.log(`3D create status=${result.status} pending=${result.body.status === "pending"} request visible=${request3dVisible}`);
  if (result.status !== 201 || !product3dRequestId || !request3dVisible) {
    throw new Error("3D request was not created or did not reach admin queue");
  }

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
  const codOrderId = result.body.id;
  const codDeliveryCodes = result.body.cod_delivery_codes || [];

  result = await customer("/api/reports", {
    method: "POST",
    body: JSON.stringify({
      target_type: "order",
      target_id: codOrderId,
      reason: "Delivery delay",
      description: "Test issue report for seller and admin visibility.",
    }),
  });
  if (result.status !== 201) throw new Error("customer order issue report failed");
  const issueReportId = result.body.id;
  const orderIssueSellerReports = await seller("/api/seller/reports");
  if (!orderIssueSellerReports.body.some((report) => report.id === issueReportId)) {
    throw new Error("order issue report was not visible to the seller");
  }
  const orderIssueAdminReports = await admin("/api/admin/reports");
  if (!orderIssueAdminReports.body.some((report) => report.id === issueReportId)) {
    throw new Error("order issue report was not visible to admin");
  }
  result = await admin(`/api/admin/reports/${issueReportId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "resolved" }),
  });
  if (result.status !== 400) throw new Error("admin closed an issue report without a resolution note");
  result = await admin(`/api/admin/reports/${issueReportId}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "resolved",
      resolution_note: "Test admin resolution.",
    }),
  });
  if (result.status !== 200) throw new Error("admin could not resolve order issue report");
  const updatedSellerReports = await seller("/api/seller/reports");
  if (!updatedSellerReports.body.some(
    (report) => report.id === issueReportId &&
      report.status === "resolved" &&
      report.resolution_note === "Test admin resolution."
  )) {
    throw new Error("seller did not receive the admin report update");
  }

  result = await seller("/api/seller/orders");
  const orderItem = (Array.isArray(result.body) ? result.body : []).find((row) => row.product_id === product2dId);
  console.log(`seller only order item found=${!!orderItem}`);
  if (!orderItem) throw new Error("seller order item not found");
  const deliveryCode = codDeliveryCodes.find((entry) => entry.order_item_id === orderItem.id)?.code;
  if (!deliveryCode) throw new Error("customer COD handoff PIN was not returned at order placement");
  if (orderItem.status !== "confirmed") {
    throw new Error(`new COD order should start confirmed, got ${orderItem.status}`);
  }
  for (const status of ["processing", "shipped", "out_for_delivery"]) {
    result = await seller(`/api/seller/orders/${orderItem.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    console.log(`seller item ${status} status=${result.status}`);
    if (status === "out_for_delivery") {
      const cancelResult = await customer(`/api/orders/${codOrderId}/cancel`, {
        method: "PATCH",
      });
      if (cancelResult.status !== 409) {
        throw new Error("customer cancellation was accepted after the item went out for delivery");
      }
      const cancellationRequest = await customer(
        `/api/orders/${codOrderId}/cancellation-request`,
        {
          method: "POST",
          body: JSON.stringify({ reason: "Local test cancellation request." }),
        }
      );
      if (cancellationRequest.status !== 201) {
        throw new Error("customer could not request cancellation after shipping");
      }
      const cancellationReportId = cancellationRequest.body.request_id;
      const [sellerCancellationReports, adminCancellationReports] = await Promise.all([
        seller("/api/seller/reports"),
        admin("/api/admin/reports"),
      ]);
      if (!sellerCancellationReports.body.some((report) => report.id === cancellationReportId)) {
        throw new Error("seller did not receive the cancellation request");
      }
      if (!adminCancellationReports.body.some((report) => report.id === cancellationReportId)) {
        throw new Error("admin did not receive the cancellation request");
      }
      const declineResult = await admin(`/api/admin/reports/${cancellationReportId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "dismissed",
          resolution_note: "Local test cancellation decision.",
        }),
      });
      if (declineResult.status !== 200) {
        throw new Error("admin could not decline the cancellation request");
      }
      const orderAfterDecline = await customer(`/api/orders/${codOrderId}`);
      if (
        orderAfterDecline.status !== 200 ||
        orderAfterDecline.body.status !== "out_for_delivery" ||
        !orderAfterDecline.body.history.some(
          (event) => event.status === "cancellation_request_rejected"
        )
      ) {
        throw new Error("declined cancellation request changed order fulfilment");
      }
    }
  }

  result = await seller(`/api/seller/orders/${orderItem.id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: "delivered" }),
  });
  if (result.status !== 409) {
    throw new Error("seller was able to mark an item delivered without delivery staff confirmation");
  }

  result = await admin(`/api/admin/orders/${codOrderId}/payment-status`, {
    method: "PATCH",
    body: JSON.stringify({ payment_status: "collected" }),
  });
  console.log(`COD collection blocked until delivery staff handoff=${result.status === 409}`);
  if (result.status !== 409) throw new Error("COD collection was accepted before delivery staff confirmation");

  const sellerReceipts = await seller("/api/seller/receipts");
  const sellerReceiptScoped = sellerReceipts.status === 200 &&
    sellerReceipts.body.some((receipt) =>
      receipt.order_id === codOrderId &&
      receipt.order_item_id === orderItem.id &&
      !receipt.driver_confirmed_at &&
      !Object.prototype.hasOwnProperty.call(receipt, "code")
    );
  if (!sellerReceiptScoped) throw new Error("seller receipt ledger missed the pending delivery staff handoff");
  const adminReceipts = await admin("/api/admin/receipts");
  const adminReceiptVisible = adminReceipts.status === 200 &&
    adminReceipts.body.some((receipt) =>
      receipt.order_id === codOrderId &&
      receipt.order_item_id === orderItem.id &&
      !receipt.driver_confirmed_at &&
      !Object.prototype.hasOwnProperty.call(receipt, "code")
    );
  console.log(`seller-scoped receipt and admin audit receipt visible=${sellerReceiptScoped && adminReceiptVisible}`);
  if (!adminReceiptVisible) throw new Error("admin receipt ledger missed the pending delivery staff handoff");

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
  const sellerReports = await seller("/api/seller/reports");
  const customerReport = (Array.isArray(sellerReports.body) ? sellerReports.body : [])
    .find((report) => report.product_id === product2dId);
  console.log(`seller report includes customer contact=${Boolean(customerReport?.reporter_email)}`);
  if (sellerReports.status !== 200 || !customerReport?.reporter_email) {
    throw new Error("seller report contact email missing");
  }
  const adminReports = await admin("/api/admin/reports");
  if (adminReports.status !== 200 || !adminReports.body.some((report) => report.product_id === product2dId)) {
    throw new Error("admin product report missing");
  }
  result = await admin("/api/admin/logs");
  const reportActivityPresent = result.body.activity_logs?.some((item) => item.action === "report_submitted");
  console.log(`report activity recorded=${Boolean(reportActivityPresent)}`);
  if (!reportActivityPresent) throw new Error("report activity was not recorded");

  result = await customer("/api/notifications");
  console.log(`notifications status=${result.status}`);

  await customer("/api/auth/logout", { method: "POST" });
  result = await admin(`/api/admin/users?paginated=1&search=customer%40test.local`);
  const lastLogoutRecorded = Boolean(result.body.users?.[0]?.last_logout_at);
  console.log(`admin user logout timestamp present=${lastLogoutRecorded}`);
  if (!lastLogoutRecorded) throw new Error("admin user last logout missing");

  for (const name of ["orders", "users", "products", "payouts", "activity", "sales"]) {
    const adminExport = await requestCsv(`/api/admin/exports/${name}.csv`, adminToken);
    console.log(`admin ${name} csv status=${adminExport.status} BOM=${adminExport.hasBom}`);
    if (adminExport.status !== 200 || !adminExport.contentType.includes("text/csv") || !adminExport.hasBom) {
      throw new Error(`${name} CSV response was not a BOM-prefixed CSV`);
    }
    if (name === "products" && !adminExport.text.includes(`"'${product2dName}"`)) {
      throw new Error("CSV formula injection prefix missing on product export");
    }
    if (name === "orders" && !adminExport.text.includes("Delivery address")) {
      throw new Error("order CSV is missing delivery address");
    }
    const customerExport = await customer(`/api/admin/exports/${name}.csv`);
    const sellerExport = await seller(`/api/admin/exports/${name}.csv`);
    console.log(`${name} exports denied customer=${customerExport.status === 403} seller=${sellerExport.status === 403}`);
    if (customerExport.status !== 403 || sellerExport.status !== 403) {
      throw new Error(`${name} CSV authorization failed`);
    }
  }

  result = await admin(`/api/admin/products/${product2dId}/moderate`, {
    method: "PATCH",
    body: JSON.stringify({ action: "remove", reason: "Local soft removal workflow test." }),
  });
  if (result.status !== 200 || result.body.is_deleted !== true) {
    throw new Error("admin product removal failed");
  }
  const allProducts = await admin("/api/admin/products?include_deleted=1");
  const visibleProducts = await admin("/api/admin/products");
  const sellerProducts = await seller("/api/seller/products");
  const orderHistory = await admin("/api/admin/orders");
  const removedRecordRetained = allProducts.body.some((product) => product.id === product2dId && product.status === "removed");
  const removedProductHidden =
    !visibleProducts.body.some((product) => product.id === product2dId) &&
    !sellerProducts.body.some((product) => product.id === product2dId);
  const orderHistoryRetained = orderHistory.body.some((order) =>
    order.items?.some((item) => item.product_id === product2dId)
  );
  console.log(`soft removal hidden=${removedProductHidden} record retained=${removedRecordRetained} order retained=${orderHistoryRetained}`);
  if (!removedRecordRetained || !removedProductHidden || !orderHistoryRetained) {
    throw new Error("soft removal did not preserve catalog and order integrity");
  }
}

main().catch((err) => {
  console.error(`Seller/admin flow failed: ${err.message}`);
  process.exitCode = 1;
});
