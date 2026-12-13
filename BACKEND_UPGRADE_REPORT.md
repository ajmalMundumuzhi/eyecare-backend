# Backend Upgrade Report

## Source baseline

The original ZIP contained a Node.js/Express + Mongoose backend. The existing admin-protected CRUD endpoints for product, category, coupon, offer, order, shipping, banner, review, customer, settings and analytics were retained and extended.

A major defect was identified before feature work: `src/modules/checkout/checkout.service.js` contained frontend-style ES module API wrappers (`export` statements and an undefined `api`) even though the backend loads it through CommonJS `require`. The controller and Stripe checkout service referenced missing functions (`previewCheckout`, `createCodOrder`, `buildCheckoutForStripe`). This prevented the checkout service contract from loading/working. It was replaced with server-side cart checkout calculation and the expected CommonJS functions.

## Implemented backend additions / changes

- **Coupons:** admin full listing, CRUD retained, uppercase code normalization, active window, minimum spend, max discount, global usage limit, per-customer redemption limit, first-order eligibility, allowlisted customer IDs, product/category targeting, redemption records, and cancellation release.
- **Offers:** expanded admin-managed scheduled discounts, product/category applicability, priority, bundle pricing and BOGO configurations; product-level/category-level discount pricing; bundle/BOGO checkout discount calculation; usage caps and release when an unpaid order is cancelled.
- **Membership:** tier CRUD/listing, percentage price benefits, and admin assignment to customers; member discounts are calculated server-side at checkout and snapshotted into orders.
- **Catalogue:** brand, gender, tags, price-range, stock, bestseller, search, sorting and pagination support; public requests cannot use query filters to reveal inactive products/categories.
- **Checkout:** repaired cart-based preview and COD flow; server-side stock/price/shipping/coupon/offer/member calculations; COD additional charge is included in totals.
- **PayPal:** encrypted credential configuration through payment settings, server-side create order/capture/cancel routes, transaction records, stock reservation, capture verification, and release on cancellation.
- **Stripe:** retains existing Checkout and webhook integration; discount amount is represented using a Stripe coupon and order totals are snapshotted.
- **Store operations:** new admin-managed content pages with SEO metadata, store locations/gallery, newsletter subscribe/unsubscribe and admin subscriber list, and generated sitemap endpoint.
- **Email:** order-received and payment-confirmation messages are sent when SMTP is configured; email failure does not roll back a committed order.
- **Admin authentication:** admin endpoints verify that the account remains active, rather than relying only on a long-lived token role claim.
- **CORS:** origin allowlist is configurable through `CORS_ORIGINS`.

## Added API endpoints

- `GET /api/coupons/admin` — all coupons (admin)
- `GET /api/offers/admin` — all offers (admin)
- `GET /api/membership` — active tiers
- `GET /api/membership/admin`, `POST /api/membership`, `PATCH /api/membership/:id`, `DELETE /api/membership/:id` — tier management (admin)
- `PATCH /api/users/:id/membership` — assign/remove tier (admin)
- `GET /api/pages/admin`, `POST /api/pages`, `PATCH /api/pages/:id`, `DELETE /api/pages/:id` — CMS (admin); `GET /api/pages/:slug` — published page
- `GET /api/stores` — active locations; `/api/stores/admin` and write routes — admin management
- `POST /api/newsletter/subscribe`, `POST /api/newsletter/unsubscribe`, `GET /api/newsletter/admin`, `DELETE /api/newsletter/admin/:id`
- `GET /api/seo/sitemap.xml`
- `GET /api/products/brands`
- `POST /api/checkout/paypal/create-order`, `/capture`, `/cancel`

## Verification

- `npm test`: **5 tests passed** (app import, coupon validation, offer validation, membership validation, bundle price calculation).
- `npm run check`: syntax validation passed across all backend JavaScript source files.
- Runtime import smoke checks passed for the Express app and PayPal/membership/CMS/store/newsletter modules.
- **No live MongoDB integration tests were run** because no database connection/credentials were supplied in this task environment.
- **No live Stripe or PayPal transaction was run**; merchant credentials and provider dashboard/webhook setup are deployment-specific.

## Requirements still needing explicit implementation/verification

- **Guest checkout is not implemented** in this backend revision. Existing order/cart/customer flows are authenticated-customer based. A secure guest workflow needs guest identity, email verification or one-time order access, and customer-safe order tracking; it should not be implemented by impersonating an existing account email.
- The admin APIs are prepared, but **the frontend admin UI must be wired to them in Phase 2**.
- Newsletter endpoint currently records subscription immediately; double-opt-in/marketing consent email workflow should be added if the client requires legally verified opt-in.
- SSL certificates, scheduled full backups, and server-level performance/CDN settings are hosting/infrastructure responsibilities, not API routes.
- The sitemap route uses conventional `/product/:slug`, `/category/:slug`, and `/pages/:slug` URLs; align these with actual frontend routes during Phase 2.
- Bundle/BOGO logic is a basic grouped-item rule based on configured applicable products/categories and `bundleQuantity`; validate campaign edge cases with the client before activating live promotions.
