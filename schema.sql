CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id=1), classic_price INTEGER NOT NULL DEFAULT 0 CHECK(classic_price>=0), collector_price INTEGER NOT NULL DEFAULT 0 CHECK(collector_price>=0), shipping INTEGER NOT NULL DEFAULT 3500 CHECK(shipping>=0), bank TEXT NOT NULL DEFAULT '', holder TEXT NOT NULL DEFAULT '', rib TEXT NOT NULL DEFAULT '', orders_enabled INTEGER NOT NULL DEFAULT 0 CHECK(orders_enabled IN (0,1)));
INSERT OR IGNORE INTO settings (id) VALUES (1);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, edition TEXT NOT NULL CHECK(edition IN ('classic','collector')), name TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
 recipient TEXT CHECK(recipient IN ('self','gift')), dedication TEXT CHECK(length(dedication)<=80),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100), price INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('new','awaiting_transfer','transfer_submitted','confirmed','shipped','delivered','cancelled')), reference TEXT NOT NULL DEFAULT '', bank TEXT NOT NULL DEFAULT '', holder TEXT NOT NULL DEFAULT '', rib TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0 CHECK(demo IN (0,1))
);
CREATE INDEX IF NOT EXISTS orders_created_at ON orders(created_at DESC);
CREATE TABLE IF NOT EXISTS login_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
-- Additive and idempotent migration. Existing orders/settings are not modified.
CREATE TABLE IF NOT EXISTS inventory (
 edition TEXT NOT NULL CHECK(edition IN ('classic','collector')),
 demo INTEGER NOT NULL DEFAULT 0 CHECK(demo IN (0,1)),
 stock INTEGER CHECK(stock IS NULL OR stock>=0),
 PRIMARY KEY(edition,demo)
);
INSERT OR IGNORE INTO inventory(edition,demo,stock) VALUES ('classic',0,NULL),('collector',0,NULL),('classic',1,NULL),('collector',1,NULL);
CREATE TABLE IF NOT EXISTS inventory_reservations (
 order_id TEXT PRIMARY KEY REFERENCES orders(id),
 edition TEXT NOT NULL,
 demo INTEGER NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity>0),
 released INTEGER NOT NULL DEFAULT 0 CHECK(released IN (0,1))
);
CREATE TABLE IF NOT EXISTS payment_receipts (
 order_id TEXT PRIMARY KEY REFERENCES orders(id),
 mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','application/pdf')),
 contents BLOB NOT NULL,
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 1000000),
 updated_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS v3_inventory_guard
BEFORE INSERT ON orders
WHEN EXISTS(SELECT 1 FROM inventory WHERE edition=NEW.edition AND demo=NEW.demo AND stock IS NOT NULL AND stock<NEW.quantity)
BEGIN
 SELECT RAISE(ABORT,'insufficient_stock');
END;
CREATE TRIGGER IF NOT EXISTS v3_inventory_reserve
AFTER INSERT ON orders
WHEN EXISTS(SELECT 1 FROM inventory WHERE edition=NEW.edition AND demo=NEW.demo AND stock IS NOT NULL)
BEGIN
 INSERT INTO inventory_reservations(order_id,edition,demo,quantity) VALUES(NEW.id,NEW.edition,NEW.demo,NEW.quantity);
 UPDATE inventory SET stock=stock-NEW.quantity WHERE edition=NEW.edition AND demo=NEW.demo;
END;
CREATE TRIGGER IF NOT EXISTS v3_inventory_release
AFTER UPDATE OF status ON orders
WHEN NEW.status='cancelled' AND OLD.status<>'cancelled' AND EXISTS(SELECT 1 FROM inventory_reservations WHERE order_id=NEW.id AND released=0)
BEGIN
 UPDATE inventory SET stock=stock+(SELECT quantity FROM inventory_reservations WHERE order_id=NEW.id) WHERE edition=NEW.edition AND demo=NEW.demo AND stock IS NOT NULL;
 UPDATE inventory_reservations SET released=1 WHERE order_id=NEW.id AND released=0;
END;

-- Additive mixed-cart grouping. Existing orders remain unchanged.
CREATE TABLE IF NOT EXISTS cart_orders (
 id TEXT PRIMARY KEY,
 token_hash TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 demo INTEGER NOT NULL CHECK(demo IN(0,1)),
 shipping INTEGER NOT NULL CHECK(shipping>=0),
 created_at TEXT NOT NULL,
 UNIQUE(token_hash,demo)
);
CREATE TABLE IF NOT EXISTS cart_order_items (
 order_id TEXT PRIMARY KEY REFERENCES orders(id),
 cart_id TEXT NOT NULL REFERENCES cart_orders(id),
 gifts TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cart_items_group ON cart_order_items(cart_id);

-- Apply after 003. No updates to orders, settings, receipts or inventory.
CREATE TABLE IF NOT EXISTS site_profile (
 id INTEGER PRIMARY KEY CHECK(id=1),
 content TEXT NOT NULL DEFAULT '{}',
 revision INTEGER NOT NULL DEFAULT 0,
 delivery_configured INTEGER NOT NULL DEFAULT 0 CHECK(delivery_configured IN (0,1))
);
INSERT OR IGNORE INTO site_profile(id) VALUES(1);
CREATE TABLE IF NOT EXISTS copy_preparation (
 order_id TEXT NOT NULL REFERENCES orders(id),
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 99),
 ready INTEGER NOT NULL CHECK(ready IN (0,1)),
 PRIMARY KEY(order_id,position)
);

-- Append-only decision history. Never backfill or rewrite earlier orders.
CREATE TABLE IF NOT EXISTS transfer_reviews (
 sequence INTEGER PRIMARY KEY,
 order_id TEXT NOT NULL REFERENCES orders(id),
 amount INTEGER NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('accepted','resubmit','rejected')),
 receipt_version TEXT,
 decided_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reviews_by_order ON transfer_reviews(order_id,sequence);
CREATE TRIGGER IF NOT EXISTS record_transfer_review
AFTER UPDATE OF status ON orders
WHEN OLD.edition='collector' AND OLD.status IN ('awaiting_transfer','transfer_submitted')
 AND NEW.status<>OLD.status AND NEW.status IN ('confirmed','awaiting_transfer','cancelled')
BEGIN
 INSERT INTO transfer_reviews(order_id,amount,decision,receipt_version,decided_at)
 VALUES(NEW.id,NEW.total,CASE NEW.status WHEN 'confirmed' THEN 'accepted' WHEN 'cancelled' THEN 'rejected' ELSE 'resubmit' END,
 (SELECT updated_at FROM payment_receipts WHERE order_id=NEW.id),NEW.updated_at);
END;

-- Private original JPEG. No public asset path and no changes to historic orders.
CREATE TABLE IF NOT EXISTS private_transfer_document (
 id INTEGER PRIMARY KEY CHECK(id=1),
 jpeg TEXT NOT NULL CHECK(length(jpeg) BETWEEN 1 AND 400000),
 binding TEXT NOT NULL,
 revision TEXT NOT NULL
);

-- One immutable checkout snapshot per order group. No historical backfill.
CREATE TABLE IF NOT EXISTS order_notifications (
 reference TEXT PRIMARY KEY NOT NULL,
 email TEXT NOT NULL CHECK(length(email) BETWEEN 5 AND 254),
 snapshot TEXT NOT NULL CHECK(length(snapshot)<=1024),
 legacy_key TEXT UNIQUE,
 payment_owner TEXT UNIQUE,
 kind TEXT NOT NULL CHECK(kind IN ('cod','verified_transfer')),
 state TEXT NOT NULL CHECK(state IN ('preview','waiting','unconfigured','queued','sending','accepted','failed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 4),
 created INTEGER NOT NULL, due INTEGER NOT NULL, accepted INTEGER
);
CREATE INDEX IF NOT EXISTS notification_due ON order_notifications(state,due);

-- The review is inserted by 005 in the same transaction as the guarded status change.
CREATE TRIGGER IF NOT EXISTS queue_verified_confirmation
AFTER INSERT ON transfer_reviews
WHEN NEW.decision='accepted' AND NEW.receipt_version IS NOT NULL
BEGIN
 UPDATE order_notifications
 SET state='queued',created=unixepoch()*1000,due=unixepoch()*1000
 WHERE payment_owner=NEW.order_id AND kind='verified_transfer' AND state='waiting'
 AND json_extract(snapshot,'$.total')=NEW.amount;
END;
