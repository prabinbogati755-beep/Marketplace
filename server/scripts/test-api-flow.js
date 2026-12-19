const base = process.env.BUYWISE_API_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
  const text = await response.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { text };
  }
  return { status: response.status, body };
}

async function login(email, password) {
  const result = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (result.status !== 200 || !result.body.token) {
    throw new Error(`login failed for ${email}: HTTP ${result.status}`);
  }
  return result.body.token;
}

async function authRequest(path, token, options = {}) {
  return request(path, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
}

async function main() {
  const stamp = Date.now();
  const signup = await request("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({
      name: "Signup Flow Test",
      username: `signup${stamp}`,
      email: `signup${stamp}@test.local`,
      password: "SignupTest!123",
    }),
  });
  console.log(`signup status=${signup.status}`);

  const customerToken = await login("customer@test.local", "CustomerTest!123");
  let result = await authRequest("/api/addresses", customerToken, {
    method: "POST",
    body: JSON.stringify({
      label: "Test",
      receiver_name: "Test Customer",
      phone: "9800000000",
      address: "Kathmandu Test Address",
      landmark: "Test",
    }),
  });
  console.log(`address status=${result.status}`);
  if (result.status !== 201) throw new Error("address creation failed");
  const addressId = result.body.id;

  await authRequest("/api/cart", customerToken, { method: "DELETE" });
  let product = await request("/api/products/1");
  const stockBefore = Number(product.body.stock);
  result = await authRequest("/api/cart", customerToken, {
    method: "POST",
    body: JSON.stringify({ product_id: 1, quantity: 1 }),
  });
  console.log(`cart add status=${result.status}`);
  result = await authRequest("/api/cart/1", customerToken, {
    method: "PATCH",
    body: JSON.stringify({ quantity: 2 }),
  });
  console.log(`cart update status=${result.status}`);
  result = await authRequest("/api/cart/1", customerToken, {
    method: "PATCH",
    body: JSON.stringify({ quantity: 1 }),
  });
  console.log(`cart normalize status=${result.status}`);
  result = await authRequest("/api/cart/1", customerToken, { method: "DELETE" });
  console.log(`cart remove status=${result.status}`);
  result = await authRequest("/api/cart", customerToken, {
    method: "POST",
    body: JSON.stringify({ product_id: 1, quantity: 1 }),
  });
  console.log(`cart re-add status=${result.status}`);

  const key = `flow-${Date.now()}`;
  result = await authRequest("/api/orders", customerToken, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify({
      address_id: addressId,
      payment_method: "cash_on_delivery",
      from_cart: true,
    }),
  });
  console.log(`checkout status=${result.status} order=${!!result.body.id}`);
  if (![200, 201].includes(result.status) || !result.body.id) throw new Error("checkout failed");
  const orderId = result.body.id;

  result = await authRequest("/api/orders", customerToken, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify({
      address_id: addressId,
      payment_method: "cash_on_delivery",
      from_cart: true,
    }),
  });
  console.log(`duplicate status=${result.status} duplicate=${result.body.duplicate === true} same_order=${result.body.id === orderId}`);

  result = await authRequest(`/api/orders/${orderId}`, customerToken);
  console.log(`order detail status=${result.status} events=${Array.isArray(result.body.history) ? result.body.history.length : 0}`);

  result = await authRequest(`/api/orders/${orderId}/cancel`, customerToken, { method: "PATCH" });
  console.log(`cancel status=${result.status} cancelled=${result.body.status === "cancelled"}`);
  product = await request("/api/products/1");
  const stockAfter = Number(product.body.stock);
  console.log(`stock restored=${stockAfter === stockBefore}`);

  result = await authRequest("/api/orders", customerToken);
  console.log(`order history status=${result.status} count=${Array.isArray(result.body) ? result.body.length : 0}`);
}

main().catch((err) => {
  console.error(`API flow failed: ${err.message}`);
  process.exitCode = 1;
});
