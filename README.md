# BillVault

[![Live Demo](https://img.shields.io/badge/Live%20Demo-billvault--in.vercel.app-0d9488?style=for-the-badge&logo=vercel&logoColor=white)](https://billvault-in.vercel.app)

**Live Demo:** [https://billvault-in.vercel.app](https://billvault-in.vercel.app)

BillVault is a client-side billing, invoicing, inventory, customer ledger, and payment tracking web application built with **React 19**, **Vite**, **Redux Toolkit**, **Supabase (Auth + PostgreSQL REST API)**, and **Browser `localStorage` (Demo Mode)**.

It enables freelancers, contractors, and small businesses to sign in with Supabase Auth to sync data across browsers/devices (or explore offline in **Demo Workspace**), generate GST-ready invoices with print/PDF previews, share clickable web payment links (`/pay`) with scannable UPI QR codes, and monitor collections, outstanding balances, and KPIs.

## Features

- **Invoicing, Multiple Templates & PDF Preview**: Create and edit GST-enabled invoices with line items, HSN/SAC codes, discounts, and 3 printable white-paper templates (**Classic Formal**, **Modern Executive**, **Compact GST Tax**) on `InvoicePreviewPage` (`/invoice-preview/:id` & `?invoiceId=`) embedding a live UPI QR code for the exact remaining balance.
- **Reports & Analytics (`/reports`)**: Lazy-loaded Recharts analytics dashboard (`ReportsPage`) featuring timeframe filtering (`3M`, `6M`, `12M`, `All Time`), CSV export, financial KPI cards with live Month-over-Month trends, Monthly Revenue vs. Billed bar charts, Cash Flow area charts, and a ranked Top Customers table.
- **Public UPI Pay Links (`/pay`)**: Standalone customer payment page (`PayLinkPage`) reading only URL parameters (`pa`, `pn`, `am`, `tn`) to show a deep `upi://pay` button, UPI ID copy fallback, and desktop QR code without accessing business `localStorage`.
- **Payment Request Sharing**: Share requests via **WhatsApp**, **Gmail**, or **Copy Message**, with direct **Preview Invoice PDF** / **Download / Print Invoice PDF** shortcuts and a clickable `/pay` URL inside the preview box.
- **Payment Tracking & Analytics**: Dedicated Overview KPIs (`PaymentKpis`), filterable/sortable transaction history with delete confirmation (`TransactionHistory`, `PaymentDetailsModal`), and overdue-prioritized receivables (`OutstandingBalances`).
- **Customer & Inventory Management**: Add, edit, and view customers with per-customer payment ledgers, and manage catalog products/services via Redux Toolkit.
- **Cloud Auth & Postgres Sync (`Supabase`) + Demo Mode**: Email/password sign-up & sign-in via Supabase Auth (`AuthContext`, `ProtectedRoute`), per-user PostgreSQL persistence with Row Level Security (`supabase/schema.sql`) and loading/retry error states, plus 1-click **Demo Workspace** fallback backed by `localStorage` (`STORAGE_ERROR_EVENT`).

## Core Architecture

- **Single-Writer Redux + `localStorage` Sync**:
  - `products` (`src/store/slices/productSlice.js`) and `customers` (`src/store/slices/customerSlice.js`) are mutated exclusively through Redux Toolkit slices, which persist changes through `src/services/storage.js`.
  - `storage.js` dispatches `STORAGE_EVENT` asynchronously via `queueMicrotask`, keeping `src/store/index.js` and `AppContext` (`src/context/AppContext.jsx`) synchronized across actions and browser tabs (`storage` event) without dispatching from inside an executing reducer.
  - `AppContext` exposes read-only mirrors for `customers` and `products`, automatically runs `reconcileInvoices` whenever invoices or payments change, and leaves `STORAGE_ERROR_EVENT` synchronous for immediate toast feedback.
- **Routing & Error Isolation (`src/App.jsx`)**:
  - Public entry routes (`/`, `/auth`, `/pay`) render outside `PageLayout` so `/pay` stays completely standalone for customers.
  - Authenticated workspace routes (`/dashboard`, `/invoices`, `/customers`, `/products`, `/payments`, `/reports`, `/business-profile`, `/invoice-preview`, `/invoice-preview/:id`, plus `*` `NotFoundPage`) render inside `PageLayout`, wrapped by `RouteGuard` (`ErrorBoundary` keyed to `location.pathname`).
- **Financial Precision & Performance (`src/utils/invoiceUtils.js`, `src/utils/paymentUtils.js`)**:
  - Centralized paise-precision payment/remaining math, timezone-safe local date overdue checks (`parseLocalDate`), and `useMemo` aggregations across Dashboard, Reports, Invoices, and Customer Ledgers.

## Tech Stack

- **UI & Charts**: React 19, React Router DOM 7, Recharts 3, Lucide React
- **State & Backend**: Redux Toolkit (`@reduxjs/toolkit`, `react-redux`), React Context (`AuthContext`, `AppContext`, `ToastContext`), Supabase JS (`@supabase/supabase-js` + Postgres REST + RLS)
- **Build & Test**: Vite 8, Jest 30, React Testing Library, ESLint 10

## Available Scripts

Install dependencies first:

```bash
npm install
```

Run scripts from the project root:

| Script | Command | Description |
| :--- | :--- | :--- |
| Dev server | `npm run dev` | Starts Vite development server (configured on port `5173`) |
| Unit & integration tests | `npm test` | Runs all Jest + React Testing Library test suites |
| Production build | `npm run build` | Bundles the app into `dist/` and copies `public/_redirects` |
| Lint | `npm run lint` | Runs ESLint across the repository |
| Preview build | `npm run preview` | Locally previews the built `dist/` bundle |

## Deployment Guide

Because BillVault uses client-side routing (including shared customer links such as `/pay?pa=...&am=...` and `/invoice-preview?invoiceId=...`), static hosts must rewrite unknown paths to `/index.html` so direct URL opens do not return HTTP 404.

### Vercel
`vercel.json` at the repository root configures a catch-all SPA rewrite:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### Netlify / Cloudflare Pages
`public/_redirects` contains:

```text
/* /index.html 200
```

Vite automatically copies `public/_redirects` to `dist/_redirects` during `npm run build`, serving `/index.html` with HTTP `200` for direct visits to `/pay` or any workspace route.

### Supabase Setup (Cloud Auth & Postgres Sync)
1. Create a free Supabase project and run [supabase/schema.sql](supabase/schema.sql) in **Supabase Dashboard → SQL Editor** to create the 5 tables (`business_profiles`, `customers`, `products`, `invoices`, `payments`) with `auth.uid() = user_id` RLS policies.
2. In **Authentication → Providers → Email**, disable **Confirm email** for instant sign-up during demos (or verify inbox emails).
3. In **Authentication → URL Configuration**, add `http://localhost:5173/**` and your live Vercel/Netlify domain (`https://your-site.vercel.app/**`).
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your local `.env` file and your Vercel/Netlify **Environment Variables** before deploying. *(If unset, BillVault automatically runs in local Demo Workspace mode.)*

### Optional `VITE_PUBLIC_URL`
See `.env.example`. When sharing `/pay` links, `buildPayPageUrl` checks `VITE_PUBLIC_URL` (if set) before falling back to `window.location.origin`:
- **Production deployments (Vercel / Netlify)**: Leave `VITE_PUBLIC_URL=` blank so `window.location.origin` is used automatically.
- **Local tunnel / preview demos**: Set `VITE_PUBLIC_URL=https://your-public-domain.example` in a local `.env` file (not committed) so shared `/pay` URLs generate as clickable HTTPS links in WhatsApp and Gmail.
