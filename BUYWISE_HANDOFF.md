# BUYWISE — FINAL LOCAL STATUS

Last updated: 2026-12-19
Branch: `finish-buywise`

## Design-only pass

## UI cleanup and CSV pass

Kept seller pages:
- Overview
- My products
- Add product
- Orders
- Earnings and payouts
- Store profile

Removed/hid from seller sidebar:
- Separate Inventory (its useful stock/movement content remains represented
  through My products and existing inventory API/data).

Kept admin pages:
- Overview
- Approvals
- Users
- Products
- Categories
- Orders
- Reports
- Payouts
- Activity log

Removed/hid from admin sidebar:
- Customers/Sellers split (combined under Users/Approvals).
- Separate Returns, Reviews and Settings pages (their useful data remains
  reachable through Orders, Reports and Payouts/Categories or existing APIs,
  but full-purpose UI consolidation remains incomplete).

Added read-only admin CSV exports:
- Orders
- Users
- Products
- Payouts
- Activity log
- Sales report by from/to date

The API test verifies admin receives 200 CSV responses and customer/seller
receive 403.

The seller and admin portals were redesigned using the existing customer
navbar, colors, sizing and Lucide icon set. No API, database, authentication
or business-logic files were changed in this pass.

Redesigned:
- Seller Center shell: sidebar, active navigation, mobile hamburger.
- Seller Overview.
- Seller Products and add-product form.
- Seller Orders.
- Seller Inventory.
- Seller Payouts.
- Seller application/pending states.
- Admin shell: sidebar, active navigation, mobile hamburger.
- Admin Overview and recent activity.
- Admin Customers.
- Admin Sellers.
- Admin Products.
- Admin Orders.
- Admin Returns.
- Admin Reports.
- Admin Reviews.
- Admin Settings.
- Admin Payouts.
- Admin Audit logs.

The portals use real returned records, sortable/searchable/paginated tables,
status badges, loading skeletons, plain empty/error states, and
confirmation dialogs for destructive seller/product actions. Customer pages
were not changed in this pass.

Skipped by design scope:
- No additional customer, auth or API redesign.
- No Cloudinary/live media UI where credentials are unavailable.
- No production deployment UI.

## Summary

BuyWise has substantial implemented customer, seller and admin/API flows and
passes local lint, build, backend syntax, migration and API-suite checks.
Browser testing is available. Desktop and 390px-width customer/admin/seller
routes were exercised, but not every UI workflow or external-media scenario
has been browser-automated.

## PASS

- Frontend ESLint: `npm run lint -- --no-cache`.
- Frontend production build: `npm run build`.
- Backend JavaScript syntax check.
- Local PostgreSQL health/categories/products smoke checks.
- Consolidated API suite: `cd server; npm run test:api`.
- Local test account seeding and login.
- Customer cart/COD/order/duplicate/cancellation/stock/API flows.
- Seller/admin/RBAC/ownership/API flows.
- Wishlist move-to-cart, reviews, reports, complaints and notifications API.
- Exact category ID/slug, search, sort and pagination API checks.
- Signup bounded call: HTTP 201.
- Fresh empty local database migration sequence:
  `000_base_schema.sql`, `001_marketplace_foundation.sql`,
  `002_cod_idempotency.sql`.
- Desktop browser load of home/admin/seller/account/product routes.
- 390px width check for account, admin, seller and product routes:
  document width was 375px for viewport 390px.
- Admin/account/product pages captured no console errors in tested reloads.
- 3D viewer opened successfully for product 1 with no console errors; only
  framework/WebGL warnings appeared.
- Mobile 3D popup and image fallback implementation was updated.

## FAIL

- No confirmed failures remain for the migration sequence or consolidated API
  suite.
- Earlier admin 390px horizontal overflow was fixed by responsive navigation;
  rechecked 375px document width at 390px viewport.

## NOT TESTED

- Every customer/seller/admin button and page in a browser.
- Complete browser checkout and role mutation flows.
- Invalid/failed remote 3D model fallback in a browser.
- External/live Cloudinary image/GLB persistence.
- Browser console on every route.
- Production/Vercel/hosted database deployment.
- Real eSewa/Khalti, SMS OTP and live email.
- Credential rotation.

## Remaining implementation/test work

- Browser-automate all role workflows and remaining buttons.
- Add purpose-built loading/empty/error UI where raw JSON or incomplete states
  are still shown.
- Verify invalid 3D URL fallback to photos.
- Verify persistent image/GLB uploads when Cloudinary credentials exist.
- Verify every mobile page for horizontal/vertical overflow.
- Verify production only with explicit approval and configured secrets.

## Migration work

An isolated fresh local database was created and the ordered migrations ran
cleanly. The runner now bootstraps `schema_migrations` before checking it and
runs 000/001/002 in order.

The initial fresh-database attempt correctly failed because 001 assumed
pre-existing base tables; 000 was added to bootstrap the base schema.

## External requirements

- Cloudinary cloud name/API key/API secret and signed-upload configuration.
- Live email provider credentials/from address, if required.
- SMS OTP provider credentials/sender, if required.
- Production approval, hosted database environment values and CORS/API
  configuration.
- Authorized credential rotation for previously exposed DB/JWT secrets.
- eSewa/Khalti credentials: skipped unless separately requested.

## Files changed for this remaining-work pass

- `server/migrations/000_base_schema.sql`
- `server/migrations/001_marketplace_foundation.sql`
- `server/migrations/002_cod_idempotency.sql`
- `server/migrations/runMigrations.js`
- `client/src/components/layout/Navbar.jsx`
- `client/src/components/product/ImageGallery.jsx`
- `client/src/components/3D/Phone.jsx`
- `client/src/pages/SellerPortal.jsx`

## Browser evidence

- Home desktop: page loaded.
- Admin desktop: page loaded with test admin login; no captured console errors.
- Account desktop/mobile: loaded with test customer login; no captured console
  errors; 375px document width at 390px viewport.
- Seller desktop/mobile: approved seller portal loaded after profile-shape fix;
  375px document width at 390px viewport.
- Admin mobile: 375px document width at 390px viewport; no captured console
  errors.
- Product 1 desktop/mobile: loaded; 375px document width at 390px viewport;
  no captured console errors.
- Product 1 3D viewer opened; no console errors, only THREE/WebGL warnings.
- Product 17 exposed empty-image-src console errors; ImageGallery was patched
  to avoid empty `src` attributes and to use photo fallback/unavailable states.

## Exact next task

Finish browser button/workflow automation and invalid-model fallback
verification, then perform a final lint/build/API/migration rerun and update
this status with final evidence.
