# Ecommerce Backend (Feature Upgrade)

This archive contains the updated Node.js / Express / MongoDB backend source. It deliberately excludes `.env`, `.git`, and `node_modules`.

## Setup

1. Install Node.js 20+ (Node 18+ is required for global `fetch`; Node 20+ is recommended).
2. Copy `.env.example` to `.env` and set deployment-specific values.
3. Generate a 32-byte encryption key, for example `openssl rand -hex 32`, and set it as `PAYMENT_SETTINGS_ENCRYPTION_KEY`.
4. Install dependencies: `npm ci`.
5. Start locally: `npm run dev`; production: `npm start`.
6. MongoDB transactions are used for order creation, stock reservation, and coupon redemption. Use a replica set or a managed MongoDB deployment that supports transactions.

## Admin configuration

- Admin authentication: `POST /api/auth/login`.
- Payment credentials are entered in the protected payment-settings admin API and encrypted at rest using `PAYMENT_SETTINGS_ENCRYPTION_KEY`.
- PayPal is configured in `/api/payment-settings` under `paypal` (enabled, sandbox/live mode, clientId, clientSecret).
- `CORS_ORIGINS` is a comma-separated allowlist.
- Set `PUBLIC_SITE_URL` to the canonical storefront origin for sitemap generation.

## Updated / expanded API modules

- Coupons: public listing and validation; protected `/api/coupons/admin` full management list; protected create/update/delete; schedule, min spend, max discount, global/per-customer usage limits, first-order checks, product/category eligibility, and redemption accounting.
- Membership: `/api/membership` public active tiers; protected admin CRUD at `/api/membership/admin` and tier creation/update/deactivation. Admin assigns a customer tier using `PATCH /api/users/:id/membership`.
- Offers: protected admin list at `/api/offers/admin`; expanded offer metadata for scheduled percentage/fixed discounts, bundles and BOGO rules. Checkout pricing applies assigned/category percentage or fixed product discounts and evaluates configured bundle/BOGO groups.
- Checkout: repaired the CommonJS checkout service contract; cart-based checkout preview and COD order creation; server-side price, stock, shipping, membership, coupon and offer calculations.
- PayPal: server-side create-order and capture endpoints at `/api/checkout/paypal/create-order` and `/api/checkout/paypal/capture`; credentials are encrypted in payment settings; capture is verified against PayPal's API.
- Content pages: protected admin CRUD at `/api/pages/admin` and public published page retrieval by slug.
- Store locator: public active locations and protected admin CRUD at `/api/stores/admin`.
- Newsletter: subscribe, unsubscribe by token, protected subscriber list and deletion.
- SEO: `/api/seo/sitemap.xml` includes active products/categories and published indexable pages.
- Catalogue: brand, gender, tags, price range, stock, bestseller, search, sorting and pagination filters; inactive products are not exposed through unauthenticated catalogue filtering.
- CORS origins can be managed through `CORS_ORIGINS` instead of editing source.

## Important deployment notes

- SSL/TLS termination and full database backup scheduling are infrastructure responsibilities, not Express endpoints. Configure them at the hosting/provider layer.
- PayPal and Stripe credentials, webhook endpoints, provider dashboards, and live-mode verification must be configured with the merchant before accepting live payments.
- Bundle/BOGO rules are configured in offers. Verify frontend presentation and specific campaign merchandising with the store owner before publishing live campaigns.
- This repository does not contain the frontend admin UI; the frontend phase must wire the new APIs into the client's screens.

## Tests

Run `npm test` for backend smoke/schema tests and `npm run check` for JavaScript syntax checks.
