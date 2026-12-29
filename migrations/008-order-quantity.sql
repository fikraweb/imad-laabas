-- Widen order quantity and preparation constraints in one atomic D1 batch.
-- Copy every dependent row, preserving keys, receipts, gift data and inventory.
CREATE TABLE orders_quantity_v2 (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, edition TEXT NOT NULL CHECK(edition IN ('classic','collector')), name TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
 recipient TEXT CHECK(recipient IN ('self','gift')), dedication TEXT CHECK(length(dedication)<=80),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100), price INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('new','awaiting_transfer','transfer_submitted','confirmed','shipped','delivered','cancelled')), reference TEXT NOT NULL DEFAULT '', bank TEXT NOT NULL DEFAULT '', holder TEXT NOT NULL DEFAULT '', rib TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0 CHECK(demo IN (0,1))
);
INSERT INTO orders_quantity_v2(id,token_hash,edition,name,phone,city,address,note,recipient,dedication,quantity,price,shipping,total,status,reference,bank,holder,rib,created_at,updated_at,demo) SELECT id,token_hash,edition,name,phone,city,address,note,recipient,dedication,quantity,price,shipping,total,status,reference,bank,holder,rib,created_at,updated_at,demo FROM orders;
CREATE TABLE inventory_reservations_quantity_v2 (
 order_id TEXT PRIMARY KEY REFERENCES orders_quantity_v2(id),
 edition TEXT NOT NULL,
 demo INTEGER NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity>0),
 released INTEGER NOT NULL DEFAULT 0 CHECK(released IN (0,1))
);
INSERT INTO inventory_reservations_quantity_v2(order_id,edition,demo,quantity,released) SELECT order_id,edition,demo,quantity,released FROM inventory_reservations;
CREATE TABLE payment_receipts_quantity_v2 (
 order_id TEXT PRIMARY KEY REFERENCES orders_quantity_v2(id),
 mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','application/pdf')),
 contents BLOB NOT NULL,
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 1000000),
 updated_at TEXT NOT NULL
);
INSERT INTO payment_receipts_quantity_v2(order_id,mime,contents,bytes,updated_at) SELECT order_id,mime,contents,bytes,updated_at FROM payment_receipts;
CREATE TABLE cart_order_items_quantity_v2 (
 order_id TEXT PRIMARY KEY REFERENCES orders_quantity_v2(id),
 cart_id TEXT NOT NULL REFERENCES cart_orders(id),
 gifts TEXT NOT NULL
);
INSERT INTO cart_order_items_quantity_v2(order_id,cart_id,gifts) SELECT order_id,cart_id,gifts FROM cart_order_items;
CREATE TABLE copy_preparation_quantity_v2 (
 order_id TEXT NOT NULL REFERENCES orders_quantity_v2(id),
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 99),
 ready INTEGER NOT NULL CHECK(ready IN (0,1)),
 PRIMARY KEY(order_id,position)
);
INSERT INTO copy_preparation_quantity_v2(order_id,position,ready) SELECT order_id,position,ready FROM copy_preparation;
CREATE TABLE transfer_reviews_quantity_v2 (
 sequence INTEGER PRIMARY KEY,
 order_id TEXT NOT NULL REFERENCES orders_quantity_v2(id),
 amount INTEGER NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('accepted','resubmit','rejected')),
 receipt_version TEXT,
 decided_at TEXT NOT NULL
);
INSERT INTO transfer_reviews_quantity_v2(sequence,order_id,amount,decision,receipt_version,decided_at) SELECT sequence,order_id,amount,decision,receipt_version,decided_at FROM transfer_reviews;
DROP TABLE transfer_reviews;
DROP TABLE copy_preparation;
DROP TABLE cart_order_items;
DROP TABLE payment_receipts;
DROP TABLE inventory_reservations;
DROP TABLE orders;
ALTER TABLE orders_quantity_v2 RENAME TO orders;
ALTER TABLE inventory_reservations_quantity_v2 RENAME TO inventory_reservations;
ALTER TABLE payment_receipts_quantity_v2 RENAME TO payment_receipts;
ALTER TABLE cart_order_items_quantity_v2 RENAME TO cart_order_items;
ALTER TABLE copy_preparation_quantity_v2 RENAME TO copy_preparation;
ALTER TABLE transfer_reviews_quantity_v2 RENAME TO transfer_reviews;
CREATE INDEX IF NOT EXISTS orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS cart_items_group ON cart_order_items(cart_id);
CREATE INDEX IF NOT EXISTS reviews_by_order ON transfer_reviews(order_id,sequence);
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
CREATE TRIGGER IF NOT EXISTS record_transfer_review
AFTER UPDATE OF status ON orders
WHEN OLD.edition='collector' AND OLD.status IN ('awaiting_transfer','transfer_submitted')
 AND NEW.status<>OLD.status AND NEW.status IN ('confirmed','awaiting_transfer','cancelled')
BEGIN
 INSERT INTO transfer_reviews(order_id,amount,decision,receipt_version,decided_at)
 VALUES(NEW.id,NEW.total,CASE NEW.status WHEN 'confirmed' THEN 'accepted' WHEN 'cancelled' THEN 'rejected' ELSE 'resubmit' END,
 (SELECT updated_at FROM payment_receipts WHERE order_id=NEW.id),NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS queue_verified_confirmation
AFTER INSERT ON transfer_reviews
WHEN NEW.decision='accepted' AND NEW.receipt_version IS NOT NULL
BEGIN
 UPDATE order_notifications
 SET state='queued',created=unixepoch()*1000,due=unixepoch()*1000
 WHERE payment_owner=NEW.order_id AND kind='verified_transfer' AND state='waiting'
 AND json_extract(snapshot,'$.total')=NEW.amount;
END;
-- End: all foreign keys remain enforced throughout.
