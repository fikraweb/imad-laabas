-- Private original JPEG. No public asset path and no changes to historic orders.
CREATE TABLE IF NOT EXISTS private_transfer_document (
 id INTEGER PRIMARY KEY CHECK(id=1),
 jpeg TEXT NOT NULL CHECK(length(jpeg) BETWEEN 1 AND 400000),
 binding TEXT NOT NULL,
 revision TEXT NOT NULL
);
