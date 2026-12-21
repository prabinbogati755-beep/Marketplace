# Marketplace Handoff

## Run Locally
- Backend: `cd server; node server.js` (`http://localhost:5000`)
- Frontend: `cd client; npm.cmd run dev -- --port 5173` (`http://localhost:5173`)

## Editorial `/home` Assets
- `client/public/assets/home/editorial/editorial-hero-woman.png`
- `client/public/assets/home/editorial/editorial-outdoor-cyclist.png`
- `client/public/assets/home/editorial/editorial-casual-comfort.png`
- `client/public/assets/home/editorial/editorial-say-it-shirt.png`
- `client/public/assets/home/editorial/editorial-funky-jacket.png`

## Screenshots Saved
- `docs/screenshots/home-editorial-desktop.png` (1440×1650)
- `docs/screenshots/home-editorial-mobile.png` (390×844)

## Design System Pass (2026-12-20)
- Wired `client/src/styles/design-system.css` (`#F5F5F2` off-white `--bg`, light Inter type scale, `.btn`/`.chip` classes) and copied all 5 `.jpg` + `.png` editorial photos to `client/public/assets/home/editorial/`.
- Files touched (11): `index.html`, `main.jsx`, `index.css`, `Home.jsx`, `ProductCard.jsx`, `SectionHeader.jsx`, `Products.jsx`, `SearchResults.jsx`, `OrderDetailPage.jsx`, `PaymentPage.jsx`, `Landing.jsx`, `ProductDetails.jsx`, `DashboardShell.jsx` (removed card star ratings and Home "View all →" links; added gradient overlays + dimensions on Say it/Funky tiles).
- Remaining: Full `bg-white` sweep inside `CartPage.jsx` / `AccountPage.jsx` / `AdminPortal.jsx` / `SellerPortal.jsx` inner cards can be refined as needed; screenshots skipped to conserve usage.

## Landing Redesign (2026-12-20)
- Replaced `/` in `Landing.jsx` and `PromoPanels.jsx` with full-screen `landing-bg.webp`/`.jpg`, scrim, hero copy, Phones+Fashion `float-card` panels (Gaming removed), and unified Login/Sign-up `glass-card` (underline fields, eye toggle, Google removed).
- Files moved to `_trash_unused/`: none (Step 5 skipped to conserve usage). Verified session persists in `localStorage` (`buywise_token`) until Logout or 401/403.

## Product Detail Redesign (2026-12-20)
- Appended `PRODUCT-ADDITIONS` to `design-system.css`; rebuilt `ProductDetails.jsx`, `ImageGallery.jsx` (thumbs left, square `object-contain`, no arrows/dots/autoplay), `ProductInfo.jsx` (side-by-side `btn`/`btn-outline`, accordion), `Reviews.jsx`, `SimilarProducts.jsx` (`pdp-related` with `ProductCard`), and added shared `LocationModal.jsx` (`buywise_location` in `localStorage`).
- Files touched (7): `design-system.css`, `ProductDetails.jsx`, `ImageGallery.jsx`, `ProductInfo.jsx`, `LocationModal.jsx`, `Reviews.jsx`, `SimilarProducts.jsx`. Not done: live browser screenshot check (skipped per instruction).

## Product Page Final 2x2 Pass (2026-12-20)
- Appended `PRODUCT-ADDITIONS-3` to `design-system.css`; split `ProductAccordion.jsx` (3 sections, closed by default, Shipping removed) and `LocationCard.jsx` into 2x2 `pdp-grid`; unified `btn-outline` buttons and added 4500ms gallery auto-slide (pauses on hover/focus/hidden, stops on thumb click).

## Product Page Repair (2026-12-20)
- Appended `PRODUCT-ADDITIONS-4`; added `useLayoutEffect` scroll-to-top and moved `Reviews` right below `ProductAccordion` in `pdp-acc`; centered `View in 3D` in `pdp-maincol`; rebuilt `LocationCard` with `.pdp-map`/`.pdp-map-search`/`.pdp-seg`/`.pdp-addr` and Leaflet `invalidateSize()` + resize listener.

## Auth Unify (2026-12-20)
- Appended `AUTH-ADDITIONS`; extracted `AuthCard.jsx` (`variant='landing'|'modal'|'page'`) with `Namaste, welcome back`, underline fields, eye toggle, outline `Login` button, real Email/Phone OTP tabs, and reused it across `Landing.jsx`, `AuthModal.jsx`, and `AuthPage.jsx` (no blue classes).
