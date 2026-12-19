# BUYWISE — Current Completion Handoff

Last updated: 2026-12-19
Branch: `finish-buywise`

## Current result

This branch contains substantial local implementation and verified API/build
checks. It is not claimed complete end-to-end because browser automation,
responsive visual verification, live persistent media, and production
verification are not available in this run.

## COMPLETED AND VERIFIED

- Frontend ESLint passes: `npm run lint -- --no-cache`.
- Frontend production build passes: `npm run build`.
- All server JavaScript syntax checks pass.
- Local PostgreSQL health, category and product smoke calls pass.
- Local test accounts can be seeded idempotently and login:
  - `customer@test.local`
  - `seller@test.local`
  - `admin@test.local`
- Seed script refuses `NODE_ENV=production` and non-local database hosts.
- Database connection startup no longer leaks the initial probe client.
- COD customer API flow passes:
  - cart add/update/remove
  - address create
  - COD checkout
  - duplicate idempotency key
  - order detail/history
  - cancellation
  - stock restoration
  - order status history
- Additive local migration `002_cod_idempotency.sql` creates a partial unique
  index for `(user_id, payment_reference)` and is tracked locally.
- Seller/admin API flow passes:
  - customer/seller denied from admin overview
  - seller 2D/3D creation starts pending
  - admin moderation
  - seller own-product edit
  - cross-seller product edit denied
  - seller suspend/reactivate
  - category creation
  - seller order processing through delivered
  - seller payout request
  - admin payout completion with settlement reference and date
  - admin audit logs
- Remaining customer features tested through APIs:
  - wishlist add/move-to-cart
  - verified-purchase review
  - product report
  - complaint/support report
  - notifications
- Product filtering audit: exact `category_id`, exact lowercase category slug,
  search, sort and pagination calls returned PostgreSQL-backed data.
- Signup was tested with a 10-second bounded Node fetch and returned 201.
  No email/OTP sending code is used in signup.
- Consolidated API suite passes:
  `cd server; npm run test:api`

## IMPLEMENTED BUT NOT VERIFIED

- Frontend account/cart/check-out/order/seller/admin pages are present, but
  browser/E2E and responsive console verification is not complete.
- 3D viewer has no fully verified remote-model loading fallback/mobile
  layout test.
- Production/Vercel configuration was not changed or verified.
- Persistent Cloudinary media was not verified.
- Full returns/refunds and every advanced admin UI mutation are only partly
  purpose-built in the frontend.

## NOT IMPLEMENTED / BLOCKED

- Live browser automation and screenshot/console validation.
- Live persistent image/GLB uploads (Cloudinary is not configured locally).
- Production deployment and hosted PostgreSQL verification.
- Credential rotation and production environment replacement.
- Real eSewa/Khalti, SMS OTP and live email providers.
- Comprehensive UI polish for every page (loading/empty/error/no-dead-button
  audit), and mobile 3D fallback validation.
- Full fresh-database migration bootstrap review. The foundation migration
  depends on pre-existing base schemas.

## Files added/modified in this run

Notable files:
- `server/scripts/seed-test-users.js`
- `server/scripts/test-api-flow.js`
- `server/scripts/test-seller-admin-flow.js`
- `server/scripts/test-all-api.js`
- `server/migrations/002_cod_idempotency.sql`
- `server/config/db.js`
- `server/controllers/sellerController.js`
- `server/controllers/adminController.js`
- `server/controllers/wishlistController.js`
- `server/controllers/productController.js`
- `server/routes/wishlistRoutes.js`
- `server/package.json`

Context, hook, page and lint cleanup files from earlier continuation work
remain in place.

## Test evidence

Commands run successfully:

- `cd client; npm run lint -- --no-cache`
- `cd client; npm run build`
- Backend syntax loop over `server/**/*.js`
- `curl.exe --max-time 10 http://localhost:5000/api/health`
- `cd server; npm run test:api`
- exact category/slug/search/sort/pagination curl checks
- upload config check (reports Cloudinary not configured)

The consolidated API suite output passed both
`test-api-flow.js: PASS` and `test-seller-admin-flow.js: PASS`.

## Local test credentials

Test account emails are listed above. Passwords are test-only values used by
the seed script/API test scripts. Do not reuse test passwords for production.

## External requirements for the user

To finish the skipped items, provide/configure:

- Cloudinary: cloud name, API key, API secret, and allowed signed-upload
  configuration.
- Live email: provider/API credentials and from address, if email
  notifications are required.
- SMS OTP: provider credentials and sender configuration, if real OTP
  delivery is required.
- Production: explicit approval, production environment variables, hosted
  PostgreSQL/Neon connection details, CORS/API URLs and Vercel deployment
  access.
- Credential rotation: authorized rotation of previously exposed database
  and JWT credentials; do not do this without the user performing/approving
  secret replacement.
- eSewa/Khalti: intentionally skipped; provide no credentials unless
  explicitly requested later.

## Acceptance matrix (Section 12 — actual evidence)

- PostgreSQL connectivity: PASS — health API/database-backed categories and
  products.
- API responses: PASS for included local customer/seller/admin test scripts.
- Authentication: PASS for test customer/seller/admin logins.
- RBAC: PASS for customer/seller denial on admin overview and cross-seller
  product edit denial.
- Stock consistency: PASS for cart checkout/cancellation stock restoration.
- Duplicate orders: PASS with matching idempotency key.
- Frontend/backend integration: NOT TESTED in browser.
- Responsive layouts: NOT TESTED.
- ESLint: PASS.
- Production build: PASS.
- Persistent file uploads: NOT TESTED/BLOCKED — Cloudinary not configured.
- Browser console errors: NOT TESTED.
- Production deployment: NOT TESTED/BLOCKED — explicit approval and production
  credentials required.
- AI/BERT: excluded.

## Exact next task

1. Run the UI in a browser and complete a visual/console/responsive audit.
2. Finish purpose-built loading/empty/error states and remove any dead UI
   buttons.
3. Verify 3D remote-model loading and photo fallback on desktop/mobile.
4. Add browser E2E coverage with authenticated test fixtures.
5. Complete remaining purpose-built admin/returns/payout UI and verify live
   persistent media when credentials are supplied.
