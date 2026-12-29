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
