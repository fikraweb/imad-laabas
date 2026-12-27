ALTER TABLE orders ADD COLUMN recipient TEXT CHECK(recipient IN ('self','gift'));
ALTER TABLE orders ADD COLUMN dedication TEXT CHECK(length(dedication)<=80);
