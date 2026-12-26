CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id=1), classic_price INTEGER NOT NULL DEFAULT 0 CHECK(classic_price>=0), collector_price INTEGER NOT NULL DEFAULT 0 CHECK(collector_price>=0), shipping INTEGER NOT NULL DEFAULT 0 CHECK(shipping>=0), bank TEXT NOT NULL DEFAULT '', holder TEXT NOT NULL DEFAULT '', rib TEXT NOT NULL DEFAULT '', orders_enabled INTEGER NOT NULL DEFAULT 0 CHECK(orders_enabled IN (0,1)));
INSERT OR IGNORE INTO settings (id) VALUES (1);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, edition TEXT NOT NULL CHECK(edition IN ('classic','collector')), name TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 10), price INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('new','awaiting_transfer','transfer_submitted','confirmed','shipped','delivered','cancelled')), reference TEXT NOT NULL DEFAULT '', bank TEXT NOT NULL DEFAULT '', holder TEXT NOT NULL DEFAULT '', rib TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0 CHECK(demo IN (0,1))
);
CREATE INDEX IF NOT EXISTS orders_created_at ON orders(created_at DESC);
CREATE TABLE IF NOT EXISTS login_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
