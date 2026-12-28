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
