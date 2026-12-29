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
