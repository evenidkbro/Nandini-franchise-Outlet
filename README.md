# Nandini: online grocery shopping and daily milk subscription

A web platform for a Nandini franchise outlet. Customers shop for groceries and milk, subscribe to daily milk, track deliveries live and raise complaints. Delivery staff get their own work screens. The shop owner manages everything from an admin dashboard.

**Team:** Abhinavya K and Bandaru Deekshitha, CMR Institute of Technology.

## Tech stack

| Part | Technology |
|---|---|
| Frontend | Next.js (App Router), React, Tailwind CSS |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| Login | JWT (JSON Web Token) with 4 roles, passwords hashed with bcrypt |
| Live tracking | Socket.IO, Leaflet and OpenStreetMap |
| Scheduled job | node-cron (builds the daily milk delivery list) |
| Payments | Razorpay (live mode with keys, demo mode without) |

## Features

**Customer**
- Register and login, saved delivery addresses with a map pin picker (OpenStreetMap)
- Shop with categories and search (vegetables, fruits, dairy, grocery and more), cart, one delivery fee for milk and groceries together
- Delivery slots every hour from 6 AM to 12 PM, cash on delivery or online payment
- Daily milk plans of 1, 2, 3, 6 or 12 months, several milk types in one plan, change packets per day
- Skip or pause a day: the plan end date moves later by the same number of days
- Extend a plan (and remove an extension), cancel one milk or all
- One-time milk orders
- Live order tracking on a map with the delivery partner's position and ETA
- Complaints with credit back: an approved missed milk delivery adds one day back to the plan
- In-app notifications

**Milk delivery staff:** a daily list for the chosen date, packet totals per milk type, customer details, Delivered and Missed buttons.

**Grocery delivery staff:** assigned orders, move status Packed, Out for delivery and Delivered, share live location for tracking.

**Admin:** dashboard with sales, milk deliveries, low stock and top products; manage orders and assign partners; build the daily milk list and assign staff; add and edit products and stock; approve or reject complaints; create and disable staff; manage delivery areas by pincode.

## Business rules

- Milk changes (skip, pause, quantity, cancel, one-time orders) close at **9 PM the evening before**.
- The daily milk list is built automatically at **9 PM** by node-cron and divided among milk staff by area.
- Delivery fee Rs 30, free above Rs 199. One-time milk fee Rs 15. Subscriptions have no delivery fee. A plan month is 30 days. These are sample values, set in `backend/.env`.
- Stock is checked and reduced inside a database transaction, so two customers cannot buy the last item.
- Delivery is only to pincodes listed under Delivery areas.

## How to run

You need Node.js and PostgreSQL installed.

1. Create the database named `nandini` in PostgreSQL (SQL Shell: `CREATE DATABASE nandini;`).
2. **Backend** (folder `backend`):
   ```
   copy .env.example .env      (then set DATABASE_URL and JWT_SECRET)
   npm install
   npm run setup               (creates tables and demo data)
   npm run dev                 (API on http://localhost:5000)
   ```
3. **Frontend** (folder `frontend`):
   ```
   npm install
   npm run dev                 (site on http://localhost:3000)
   ```
4. Open http://localhost:3000

### Demo logins

| Role | Email | Password |
|---|---|---|
| Customer | test@nandini.com | test123 |
| Admin | admin@nandini.com | Admin@123 |
| Milk delivery staff | milk@nandini.com | Milk@123 |
| Grocery delivery staff | ravi@nandini.com | Ravi@123 |

Change these passwords before any real use.

### Payments

- Without Razorpay keys, set `DEMO_PAYMENTS=1` in `backend/.env`. The Pay button then shows a confirmation box and marks the order or plan as paid. No real money is used.
- With a Razorpay account, put `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `backend/.env`. Payments then use the real Razorpay checkout and the signature is verified on the server (HMAC SHA256).

## Project structure

```
backend/
  sql/schema.sql          all database tables
  src/server.js           starts Express, Socket.IO and the nightly job
  src/routes/             one file per feature (auth, orders, subscriptions, milk, complaints, staff, admin, payments)
  src/middleware/auth.js  JWT check and role check
  src/jobs/dailyList.js   node-cron daily milk list
  src/sockets/            live tracking
  src/services/           pricing, ETA, notifications
frontend/app/
  products, cart, orders, subscription (milk), track, complaints (help)
  staff                   milk and grocery delivery screens
  admin                   admin dashboard
  components, lib         navbar, map pin picker, API helper, payment helper
```

## Limitations and future work

- SMS and WhatsApp: notifications are saved in the app and logged by the server. One function (`sendExternal` in `backend/src/services/notify.js`) is the single place to connect an SMS or WhatsApp provider (for example Twilio or MSG91) once the shop has an account.
- Razorpay live mode needs the shop's registered business account.
- Customer addresses fall back to the pincode area centre when no map pin is chosen, so tracking is approximate for those.
- Sample prices, fees and demo passwords must be replaced with the shop's real values before launch.
"# Nandini-franchise-Outlet" 
