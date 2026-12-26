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
