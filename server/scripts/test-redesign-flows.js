const assert = require("assert");

const BASE = process.env.API_BASE_URL || "http://localhost:5000";

// Minimal valid 1x1 PNG (68 bytes)
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

// Minimal valid GLB header ("glTF" magic + version 2 + length 12)
const TINY_GLB_BASE64 = Buffer.from([
  0x67, 0x6c, 0x54, 0x46, // "glTF"
  0x02, 0x00, 0x00, 0x00, // version 2
  0x0c, 0x00, 0x00, 0x00, // length 12
]).toString("base64");

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function login(email, password) {
  const res = await req("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.strictEqual(res.status, 200, `Login failed for ${email}: ${res.text}`);
  return res.json;
}

async function main() {
  // 1. Unauthenticated checks -> 401
  const unauthProfile = await req("/api/auth/me");
  assert.strictEqual(unauthProfile.status, 401, "Expected 401 for /api/auth/me");
  const unauthAdmin = await req("/api/admin/users");
  assert.strictEqual(unauthAdmin.status, 401, "Expected 401 for /api/admin/users");

  // Login all 3 roles
  const customerAuth = await login("customer@test.local", "CustomerTest!123");
  const sellerAuth = await login("seller@test.local", "SellerTest!123");
  const adminAuth = await login("admin@test.local", "AdminTest!123");

  const cHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${customerAuth.token}` };
  const sHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${sellerAuth.token}` };
  const aHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${adminAuth.token}` };

  // 2. Role authorization -> 403
  assert.strictEqual((await req("/api/admin/users", { headers: cHeaders })).status, 403);
  assert.strictEqual((await req("/api/admin/users/export.csv", { headers: cHeaders })).status, 403);
  assert.strictEqual((await req("/api/admin/3d-requests", { headers: sHeaders })).status, 403);
  assert.strictEqual((await req("/api/seller/products", { headers: cHeaders })).status, 403);

  // 3. Profile update & avatar upload
  const avatarRes = await req("/api/auth/profile/avatar", {
    method: "POST",
    headers: cHeaders,
    body: JSON.stringify({
      fileName: "avatar.png",
      mimeType: "image/png",
      data: TINY_PNG_DATA_URL,
    }),
  });
  assert.strictEqual(avatarRes.status, 200, `Avatar upload failed: ${avatarRes.text}`);
  assert(avatarRes.json.avatar_url.startsWith("/uploads/profile-photos/"), "Expected local avatar_url");

  const profileRes = await req("/api/auth/profile", {
    method: "PATCH",
    headers: cHeaders,
    body: JSON.stringify({ name: "BuyWise Test Customer", phone: "9812345678" }),
  });
  assert.strictEqual(profileRes.status, 200, `Profile update failed: ${profileRes.text}`);
  assert.strictEqual(profileRes.json.user.phone, "9812345678");

  // 4. Seller image upload & cannot upload model_3d
  const sellerModelDeny = await req("/api/uploads/file", {
    method: "POST",
    headers: sHeaders,
    body: JSON.stringify({ kind: "model_3d", fileName: "hack.glb", data: TINY_GLB_BASE64 }),
  });
  assert.strictEqual(sellerModelDeny.status, 403, "Seller must not be allowed to upload model_3d");

  const prodImgRes = await req("/api/uploads/file", {
    method: "POST",
    headers: sHeaders,
    body: JSON.stringify({
      kind: "product_image",
      fileName: "product.png",
      mimeType: "image/png",
      data: TINY_PNG_DATA_URL,
    }),
  });
  assert.strictEqual(prodImgRes.status, 201, `Product image upload failed: ${prodImgRes.text}`);

  const cats = await req("/api/categories");
  assert(Array.isArray(cats.json) && cats.json.length > 0, "Expected categories");
  const catId = cats.json[0].id;

  // 5. Seller creates product with request_3d: true (and attempts model_3d injection which must be ignored)
  const createProd = await req("/api/seller/products", {
    method: "POST",
    headers: sHeaders,
    body: JSON.stringify({
      name: "Redesign Test Lamp",
      category_id: catId,
      price: 1999,
      short_description: "Minimal desk lamp",
      images: [prodImgRes.json.url],
      model_3d: "https://evil.example/fake.glb",
      request_3d: true,
      seller_note: "Please model the shade",
    }),
  });
  assert.strictEqual(createProd.status, 201, `Create product failed: ${createProd.text}`);
  assert.strictEqual(createProd.json.model_3d, null, "Seller must not be able to set model_3d directly");
  assert.strictEqual(createProd.json.request_3d_status, "requested");
  const productId = createProd.json.id;
  const requestId = createProd.json.request_3d_id;

  // 6. Admin lists 3D requests, uploads GLB, marks ready
  const reqList = await req("/api/admin/3d-requests?status=requested", { headers: aHeaders });
  assert.strictEqual(reqList.status, 200);
  assert(reqList.json.some((r) => r.id === requestId), "Admin should see new 3D request");

  const adminGlbRes = await req("/api/uploads/file", {
    method: "POST",
    headers: aHeaders,
    body: JSON.stringify({
      kind: "model_3d",
      productId,
      fileName: "lamp.glb",
      mimeType: "model/gltf-binary",
      data: TINY_GLB_BASE64,
    }),
  });
  assert.strictEqual(adminGlbRes.status, 201, `Admin GLB upload failed: ${adminGlbRes.text}`);

  const readyRes = await req(`/api/admin/3d-requests/${requestId}`, {
    method: "PATCH",
    headers: aHeaders,
    body: JSON.stringify({
      status: "ready",
      admin_note: "Published GLB model",
      model_url: adminGlbRes.json.url,
      model_object_key: adminGlbRes.json.objectKey,
    }),
  });
  assert.strictEqual(readyRes.status, 200, `Mark 3D ready failed: ${readyRes.text}`);
  assert.strictEqual(readyRes.json.status, "ready");

  // 7. Admin approves product & verifies public visibility with model_3d
  const approveProd = await req(`/api/admin/products/${productId}/moderate`, {
    method: "PATCH",
    headers: aHeaders,
    body: JSON.stringify({ action: "approve" }),
  });
  assert.strictEqual(approveProd.status, 200);

  const pubDetail = await req(`/api/products/${productId}`);
  assert.strictEqual(pubDetail.status, 200);
  assert.strictEqual(pubDetail.json.model_3d, adminGlbRes.json.url);

  // 8. Admin Users CSV export security & filtering
  const csvRes = await req("/api/admin/users/export.csv?role=customer", { headers: aHeaders });
  assert.strictEqual(csvRes.status, 200);
  assert(csvRes.text.includes('"user_id","name","email","phone","role","avatar_url","created_at"'), "Expected safe CSV headers");
  assert(!csvRes.text.includes("password_hash"), "CSV must never expose password_hash");
  assert(csvRes.text.includes("customer@test.local"), "Expected customer in filtered CSV");
  assert(!csvRes.text.includes("admin@test.local"), "Admin should be filtered out of role=customer CSV");

  // 9. Seller deletes own product
  const delRes = await req(`/api/seller/products/${productId}`, {
    method: "DELETE",
    headers: sHeaders,
  });
  assert.strictEqual(delRes.status, 200, `Seller delete failed: ${delRes.text}`);

  console.log("ALL REDESIGN API & PERMISSION TESTS PASSED!");
}

main().catch((err) => {
  console.error("Redesign flow test failed:", err);
  process.exit(1);
});
