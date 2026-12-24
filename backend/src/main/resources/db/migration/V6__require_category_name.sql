ALTER TABLE category ADD CONSTRAINT ck_category_name CHECK (name ~ '\S');
