-- Nandini database schema (PostgreSQL). Safe to run more than once.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,             -- stored in lower case
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'customer'
                CHECK (role IN ('customer','milk_staff','grocery_staff','admin')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sort INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  category_id INT NOT NULL REFERENCES categories(id),
  name        TEXT NOT NULL,
  unit        TEXT NOT NULL,
  price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  stock       INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_milk     BOOLEAN NOT NULL DEFAULT FALSE,     -- milk is for subscription / one-time, stock not tracked
  image       TEXT,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name, unit)
);

CREATE TABLE IF NOT EXISTS service_areas (
  pincode TEXT PRIMARY KEY,
  area    TEXT,
  active  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS addresses (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label      TEXT NOT NULL DEFAULT 'Home',
  text       TEXT NOT NULL,
  pincode    TEXT NOT NULL,
  lat        DOUBLE PRECISION,
  lng        DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id             SERIAL PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  user_id        INT NOT NULL REFERENCES users(id),
  address_label  TEXT,
  address_text   TEXT NOT NULL,
  pincode        TEXT NOT NULL,
  lat            DOUBLE PRECISION,
  lng            DOUBLE PRECISION,
  delivery_date  DATE NOT NULL,
  slot           TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('COD','ONLINE')),
  payment_status TEXT NOT NULL DEFAULT 'Pending'
                 CHECK (payment_status IN ('Pending','Paid','Failed','Refunded')),
  status         TEXT NOT NULL DEFAULT 'Placed'
                 CHECK (status IN ('Placed','Packed','Out for delivery','Delivered','Cancelled')),
  subtotal       NUMERIC(10,2) NOT NULL,
  delivery_fee   NUMERIC(10,2) NOT NULL DEFAULT 0,
  total          NUMERIC(10,2) NOT NULL,
  assigned_to    INT REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id);
CREATE INDEX IF NOT EXISTS orders_date_idx ON orders(delivery_date);

CREATE TABLE IF NOT EXISTS order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INT NOT NULL REFERENCES products(id),
  name       TEXT NOT NULL,
  unit       TEXT NOT NULL,
  price      NUMERIC(10,2) NOT NULL,
  qty        INT NOT NULL CHECK (qty > 0)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id             SERIAL PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  user_id        INT NOT NULL REFERENCES users(id),
  product_id     INT NOT NULL REFERENCES products(id),
  product_name   TEXT NOT NULL,                  -- name + unit, e.g. "Toned Milk 500 ml"
  unit_price     NUMERIC(10,2) NOT NULL,
  qty            INT NOT NULL CHECK (qty > 0),
  months         INT NOT NULL CHECK (months IN (1,2,3,6,12)),
  start_date     DATE NOT NULL,
  total_days     INT NOT NULL,                   -- paid delivery days (extend / credit add to this)
  slot           TEXT NOT NULL,
  address_text   TEXT NOT NULL,
  pincode        TEXT NOT NULL,
  lat            DOUBLE PRECISION,
  lng            DOUBLE PRECISION,
  amount         NUMERIC(10,2) NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'Pending'
                 CHECK (payment_status IN ('Pending','Paid','Failed','Refunded')),
  status         TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Cancelled','Completed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subs_user_idx ON subscriptions(user_id);

CREATE TABLE IF NOT EXISTS skipped_days (
  subscription_id INT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  day             DATE NOT NULL,
  PRIMARY KEY (subscription_id, day)
);

-- One row per milk delivery: generated daily from subscriptions, or created for one-time orders.
CREATE TABLE IF NOT EXISTS milk_deliveries (
  id              SERIAL PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('subscription','onetime')),
  subscription_id INT REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id         INT NOT NULL REFERENCES users(id),
  delivery_date   DATE NOT NULL,
  slot            TEXT NOT NULL,
  product_name    TEXT NOT NULL,
  qty             INT NOT NULL CHECK (qty > 0),
  address_text    TEXT NOT NULL,
  pincode         TEXT NOT NULL,
  lat             DOUBLE PRECISION,
  lng             DOUBLE PRECISION,
  amount          NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_status  TEXT NOT NULL DEFAULT 'Pending'
                  CHECK (payment_status IN ('Pending','Paid','Failed','Refunded')),
  status          TEXT NOT NULL DEFAULT 'Scheduled'
                  CHECK (status IN ('Scheduled','Delivered','Missed','Cancelled')),
  assigned_to     INT REFERENCES users(id),
  credited        BOOLEAN NOT NULL DEFAULT FALSE,   -- a missed day that was credited back
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at    TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS milk_sub_day_uq
  ON milk_deliveries(subscription_id, delivery_date) WHERE subscription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS milk_date_idx ON milk_deliveries(delivery_date);
CREATE INDEX IF NOT EXISTS milk_user_idx ON milk_deliveries(user_id);

CREATE TABLE IF NOT EXISTS complaints (
  id               SERIAL PRIMARY KEY,
  user_id          INT NOT NULL REFERENCES users(id),
  order_id         INT REFERENCES orders(id),
  milk_delivery_id INT REFERENCES milk_deliveries(id),
  type             TEXT NOT NULL,
  description      TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Approved','Rejected')),
  admin_note       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at      TIMESTAMPTZ,
  CHECK (order_id IS NOT NULL OR milk_delivery_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS payments (
  id                  SERIAL PRIMARY KEY,
  user_id             INT NOT NULL REFERENCES users(id),
  kind                TEXT NOT NULL CHECK (kind IN ('order','subscription','milk')),
  ref_id              INT NOT NULL,
  amount              NUMERIC(10,2) NOT NULL,
  provider            TEXT NOT NULL DEFAULT 'razorpay',
  provider_order_id   TEXT,
  provider_payment_id TEXT,
  status              TEXT NOT NULL DEFAULT 'Created',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_tracking (
  order_id   INT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  lat        DOUBLE PRECISION NOT NULL,
  lng        DOUBLE PRECISION NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  read       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notif_user_idx ON notifications(user_id, read);
