# Nandini Backend

Express + PostgreSQL + JWT + Socket.IO + node-cron. This replaces the browser localStorage used in the frontend prototype.

## Set up (Windows, about 15 minutes)

1. **Install PostgreSQL** from postgresql.org (keep port 5432, and remember the password you set for the `postgres` user).
2. **Create the database.** Open "SQL Shell (psql)", press Enter through the questions, type your password, then:
   ```
   CREATE DATABASE nandini;
   ```
3. **Put this folder** at `C:\Nandini\backend` (next to `frontend`). Open it in VS Code: File > Open Folder.
4. **Create `.env`:** copy `.env.example` to a new file named `.env`. Set `DATABASE_URL` (your password) and `JWT_SECRET` (a long random text; the command to make one is inside the file).
5. In the VS Code terminal (inside `backend`):
   ```
   npm install
   npm run setup      # creates tables and demo data
   npm run dev        # starts the API on http://localhost:5000
   ```
6. Open http://localhost:5000/api/health in the browser. You should see `{"ok":true,...}`.
7. In a **second terminal**, run `npm run smoke`. It tests the main flows and prints PASS / FAIL.

Demo logins (created by `npm run seed`, change the passwords before any real use):

| Role | Email | Password |
|---|---|---|
| Admin | admin@nandini.com | Admin@123 |
| Milk delivery staff | milk@nandini.com | Milk@123 |
| Grocery delivery staff | ravi@nandini.com | Ravi@123 |
| Customer | test@nandini.com | test123 |

## What is where

| Folder / file | Purpose |
|---|---|
| `sql/schema.sql` | All tables (users, products, orders, subscriptions, milk_deliveries, complaints, payments, tracking...) |
| `src/server.js` | Starts Express, Socket.IO and the nightly job |
| `src/routes/*` | One file per feature (auth, orders, subscriptions, milk, complaints, staff, admin, payments...) |
| `src/middleware/auth.js` | JWT check and role check |
| `src/jobs/dailyList.js` | **node-cron**: at 9 PM builds tomorrow's milk delivery list and splits it between milk staff |
| `src/sockets/index.js` | **Socket.IO** live tracking |
| `src/services/*` | Pricing, ETA, notifications, order status rules |
| `frontend-integration/api.js` | Helper to call this API from Next.js |

## Business rules built in

- Roles: `customer`, `milk_staff`, `grocery_staff`, `admin`. Public registration only makes customers. Admin creates staff.
- Passwords are hashed with bcrypt. Login returns a JWT (7 days). Login attempts are rate limited.
- Delivery slots: 6 hourly slots, 6 AM to 12 PM. Delivery only to pincodes in `service_areas`.
- Grocery delivery fee: Rs 30, free from Rs 199. One-time milk: Rs 15 flat. Subscription: free. **All are sample values**, set them in `.env`.
- Stock is checked and reduced inside a database transaction (two people cannot buy the last item). Cancelling a "Placed" order returns stock.
- Milk plans: 1, 2, 3, 6, 12 months (30 days each). Skip or pause adds the day to the end of the plan. Extend adds days.
- **Cut-off:** milk changes (skip, pause, one-time order, quantity, cancel) close at 9 PM the evening before.
- Order flow: Placed > Packed > Out for delivery > Delivered. Staff can only move forward one step on orders assigned to them.
- Complaints: if the admin approves a "Missed delivery" complaint on a subscription day, one day is credited back to the plan.

## API summary

Send `Authorization: Bearer <token>` on everything except the Public routes. All paths start with `/api`.

**Public:** `GET /config` `GET /categories` `GET /products?category=&q=` `GET /milk-products` `GET /service-areas` `GET /service-areas/check?pincode=` `GET /health`

**Auth:** `POST /auth/register` `POST /auth/login` `GET /auth/me` `POST /auth/change-password`

**Customer:**
- Addresses: `GET/POST /addresses`, `PUT/DELETE /addresses/:id`
- Orders: `POST /orders`, `GET /orders`, `GET /orders/:id`, `GET /orders/:id/tracking`, `POST /orders/:id/cancel`
- Subscriptions: `POST /subscriptions`, `GET /subscriptions`, `POST /subscriptions/:id/skip`, `DELETE /subscriptions/:id/skip/:date`, `POST /subscriptions/:id/pause`, `POST /subscriptions/:id/extend`, `POST /subscriptions/:id/cancel`
- One-time milk: `POST /milk/onetime`, `GET /milk/deliveries`, `PATCH/DELETE /milk/onetime/:id`
- Complaints: `POST /complaints`, `GET /complaints`
- Payments: `POST /payments/razorpay/create`, `POST /payments/razorpay/verify`
- Notifications: `GET /notifications`, `POST /notifications/read-all`

**Staff:** `GET /staff/milk?date=`, `PATCH /staff/milk/:id` (Delivered / Missed), `GET /staff/orders`, `PATCH /staff/orders/:id/status`, `POST /staff/location`

**Admin:** `GET /admin/dashboard`, products (`GET/POST /admin/products`, `PUT/DELETE /admin/products/:id`, `PATCH /admin/products/:id/stock`), `POST /admin/categories`, `POST/DELETE /admin/service-areas`, `GET /admin/users`, `POST /admin/staff`, `PATCH /admin/users/:id/active`, `GET /admin/orders`, `PATCH /admin/orders/:id/assign`, `PATCH /admin/orders/:id/status`, `GET /admin/milk`, `PATCH /admin/milk/assign`, `POST /admin/milk/generate`, `POST /admin/mark-paid`, `GET /admin/reports`, complaints (`GET /complaints/all`, `PATCH /complaints/:id`)

## Live tracking

The delivery partner's phone sends its position, and the customer's map moves.
- **Partner:** `socket.emit("location", { orderId, lat, lng })` every few seconds, or `POST /api/staff/location`. Only for orders assigned to them while "Out for delivery".
- **Customer:** `socket.emit("track:join", { orderId })`, then `socket.on("location", ...)`. The payload includes `etaMinutes`.
- ETA is straight-line distance at `DELIVERY_SPEED_KMPH`. For road-accurate ETA, change `src/services/geo.js` to call OSRM or OpenRouteService.
- The customer's address needs `lat`/`lng` for ETA. The frontend can send them when saving an address (browser geolocation or a map click).

## Still to do before real customers

- **SMS / WhatsApp:** `src/services/notify.js` saves in-app notifications and has a marked place (`sendExternal`) to call your SMS provider. Not connected yet.
- **Razorpay:** the code is written but needs your keys in `.env`; test with Razorpay TEST keys first. Refunds are marked in the database but must be sent from the Razorpay dashboard.
- **Frontend:** the pages still use localStorage. Switch them to `frontend-integration/api.js` one page at a time (login, register, products, cart, subscription, orders, track).
- **Deploy:** use HTTPS, a strong `JWT_SECRET`, changed demo passwords, a managed PostgreSQL, and set `CORS_ORIGIN` to your real website address.
- Tests so far: the SQL was run against PostgreSQL 16 and the code was syntax-checked. The full server and `npm run smoke` still need to be run on your machine.
