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
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 9),
 ready INTEGER NOT NULL CHECK(ready IN (0,1)),
 PRIMARY KEY(order_id,position)
);
