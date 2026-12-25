-- Hunger, thirst, hygiene and mood; food and drink people carry with them; and what a trade asks of newcomers.
ALTER TABLE stat_definitions DROP CONSTRAINT stat_definitions_category_check, ADD CONSTRAINT stat_definitions_category_check CHECK (category IN ('fitness','skill','social','career','finance','legal','needs'));
INSERT INTO stat_definitions VALUES
('satiety','needs','No bụng','stored','percent',0,100,80,'Ăn','Thời gian chơi','Dưới 20: lương ca giảm 15%'),
('hydration','needs','Đủ nước','stored','percent',0,100,80,'Uống','Thời gian chơi','Dưới 20: lương ca giảm 15%'),
('hygiene','needs','Vệ sinh','stored','percent',0,100,85,'Tắm','Thời gian chơi','Dưới 20: lương ca giảm 5%'),
('mood','needs','Tinh thần','stored','percent',0,100,70,'Trò chuyện, giải trí, ăn ngon','Thời gian chơi','Từ 75: lương ca tăng 5%');
INSERT INTO character_stats(character_id, stat_key, value) SELECT c.id, d.key, d.default_value FROM characters c, stat_definitions d WHERE d.category = 'needs' ON CONFLICT DO NOTHING;

CREATE TABLE goods (
  code text PRIMARY KEY, name text NOT NULL UNIQUE, about text NOT NULL, kind text NOT NULL CHECK (kind IN ('food','drink','care')),
  price bigint NOT NULL CHECK (price > 0), satiety smallint NOT NULL DEFAULT 0, hydration smallint NOT NULL DEFAULT 0, hygiene smallint NOT NULL DEFAULT 0, mood smallint NOT NULL DEFAULT 0, energy smallint NOT NULL DEFAULT 0,
  raw boolean NOT NULL DEFAULT false,                     -- has to be cooked at home
  in_cafe boolean NOT NULL, in_shop boolean NOT NULL, sort_order smallint NOT NULL);
CREATE TABLE character_goods (
  character_id uuid NOT NULL REFERENCES characters(id), good_code text NOT NULL REFERENCES goods(code),
  quantity smallint NOT NULL CHECK (quantity BETWEEN 0 AND 50), PRIMARY KEY (character_id, good_code));
CREATE INDEX ix_character_goods_code ON character_goods(good_code);

ALTER TABLE job_types ADD COLUMN min_level smallint NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 50), ADD COLUMN about text NOT NULL DEFAULT '';

GRANT SELECT ON goods, character_goods TO realm_app;
GRANT INSERT, UPDATE (quantity) ON character_goods TO realm_app;
