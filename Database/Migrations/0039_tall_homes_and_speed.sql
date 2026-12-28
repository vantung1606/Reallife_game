-- Houses of up to five storeys, a choice of ways to build them, diamonds that shorten the work, and a handbook that remembers what was explained.
ALTER TABLE home_levels DROP CONSTRAINT home_levels_level_check, ADD CONSTRAINT home_levels_level_check CHECK (level BETWEEN 1 AND 7),
  ADD COLUMN life_level smallint NOT NULL DEFAULT 1 CHECK (life_level BETWEEN 1 AND 60);
COMMENT ON COLUMN home_levels.life_level IS 'The level of the player from which builders accept the order.';
ALTER TABLE homes DROP CONSTRAINT homes_level_check, ADD CONSTRAINT homes_level_check CHECK (level BETWEEN 1 AND 7);
ALTER TABLE home_layouts DROP CONSTRAINT home_layouts_floor_check, ADD CONSTRAINT home_layouts_floor_check CHECK (floor BETWEEN 0 AND 4);
ALTER TABLE character_furniture DROP CONSTRAINT character_furniture_floor_check, ADD CONSTRAINT character_furniture_floor_check CHECK (floor BETWEEN 0 AND 4);

-- How a house looks from the street. The shapes are drawn by WebClient/src/world/styles.ts under the same numbers; prices and minutes are for one storey.
CREATE TABLE home_styles (
  id smallint PRIMARY KEY CHECK (id >= 0), name text NOT NULL UNIQUE, about text NOT NULL,
  category text NOT NULL CHECK (category IN ('basic','modern','luxury','special')),
  price bigint NOT NULL CHECK (price > 0), minutes smallint NOT NULL CHECK (minutes > 0), min_level smallint NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 7), sort_order smallint NOT NULL UNIQUE);
INSERT INTO home_levels(level, name, description, price, minutes, life_level) VALUES
  (6, 'Biệt thự bốn tầng', 'Thêm một tầng trọn vẹn: sàn, tường, cửa, đèn và cầu thang; mái được dời lên trên.', 700000, 50, 5),
  (7, 'Biệt thự năm tầng', 'Tầng thứ năm, cao nhất khu phố. Cần lô đất rộng và tường chịu lực ở mọi tầng.', 1000000, 70, 8);
INSERT INTO home_styles(id, name, about, category, price, minutes, min_level, sort_order) VALUES
  (0, 'Nguyên bản', 'Dáng nhà lúc bạn mới nhận, đổi theo từng cấp nhà.', 'basic', 8000, 2, 1, 1),
  (1, 'Nhà mái Thái', 'Mái dốc cao, nhiều đầu hồi so le, gian trước nhô ra trên hàng cột.', 'basic', 15000, 3, 1, 2),
  (2, 'Nhà mái Nhật', 'Mái thấp, hiên rộng ở từng tầng, khung gỗ sẫm và cửa ô nhỏ.', 'basic', 18000, 3, 1, 3),
  (3, 'Nhà làng quê Việt', 'Mái ngói uốn đầu đao, cửa gỗ bức bàn, hàng cột tròn và hiên lát gạch.', 'basic', 14000, 3, 1, 4),
  (4, 'Nhà phố hiện đại', 'Mái bằng, khối hộp so le, lam gỗ và ban công kính, sân thượng có giàn cây.', 'modern', 20000, 4, 1, 5),
  (5, 'Nhà tối giản', 'Khối trắng trượt nhẹ qua từng tầng, dải kính dài, không chi tiết thừa.', 'modern', 19000, 3, 1, 6),
  (6, 'Nhà Bắc Âu', 'Mái nhọn không hiên, vách ván, cửa kính lớn dưới nóc nhà.', 'modern', 17000, 3, 1, 7),
  (7, 'Nhà nhiệt đới', 'Hiên rộng suốt mặt tiền, vách lam gỗ, mái hai lớp cho gió lùa qua.', 'modern', 22000, 4, 1, 8),
  (8, 'Biệt thự châu Âu', 'Gờ phào ở mỗi tầng, đá góc, cửa vòm, hàng cột đỡ ban công và mái dốc đứng.', 'luxury', 40000, 6, 3, 9),
  (10, 'Biệt thự sân vườn', 'Kính suốt mặt tiền, bồn cây ở từng tầng, thảm cỏ và cây trên mái.', 'luxury', 45000, 6, 4, 10),
  (9, 'Nhà gỗ', 'Tường gỗ tròn xếp chồng, móng đá, mái thấp rộng và ban công gỗ.', 'special', 24000, 4, 1, 11),
  (11, 'Nhà nghỉ dưỡng', 'Mái lá hai tầng, cột đôi, đèn lồng, cửa xếp mở hết mặt trước.', 'special', 32000, 5, 3, 12),
  (12, 'Nhà ven hồ', 'Vách ván ngang, mái kiểu nhà kho, sàn gỗ và dây thừng giữa các cột.', 'special', 21000, 4, 1, 13);

ALTER TABLE homes ADD COLUMN style smallint NOT NULL DEFAULT 0 REFERENCES home_styles(id);
CREATE INDEX ix_homes_style ON homes(style);
-- Work on a house is a new level or another style. A level is built once, a style may come back.
ALTER TABLE home_works ADD COLUMN kind text NOT NULL DEFAULT 'level' CHECK (kind IN ('level','style')), ADD COLUMN style smallint REFERENCES home_styles(id),
  ADD CONSTRAINT ck_work_style CHECK ((kind = 'style') = (style IS NOT NULL));
CREATE INDEX ix_home_works_style ON home_works(style) WHERE style IS NOT NULL;
DROP INDEX ux_home_works_level;
CREATE UNIQUE INDEX ux_home_works_level ON home_works(parcel_id, target_level) WHERE kind = 'level';

-- Diamonds that made work end sooner.
ALTER TABLE gem_entries DROP CONSTRAINT gem_entries_kind_check, ADD CONSTRAINT gem_entries_kind_check CHECK (kind IN ('weekly','daily','top_up','exchange','outfit','speed'));
CREATE TABLE work_speedups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, gem_entry_id bigint NOT NULL UNIQUE REFERENCES gem_entries(id),
  home_work_id uuid REFERENCES home_works(id), development_id uuid REFERENCES developments(id), CHECK (num_nonnulls(home_work_id, development_id) = 1),
  percent smallint NOT NULL CHECK (percent IN (25, 50, 75, 100)), gems integer NOT NULL CHECK (gems > 0), seconds integer NOT NULL CHECK (seconds >= 0), created_at timestamptz NOT NULL DEFAULT now());
COMMENT ON COLUMN work_speedups.seconds IS 'How much sooner the work ends.';
CREATE INDEX ix_work_speedups_home ON work_speedups(home_work_id) WHERE home_work_id IS NOT NULL;
CREATE INDEX ix_work_speedups_land ON work_speedups(development_id) WHERE development_id IS NOT NULL;
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON work_speedups FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- What the handbook has explained to a character. No row: not started.
CREATE TABLE guide_progress (
  character_id uuid NOT NULL REFERENCES characters(id), guide text NOT NULL CHECK (length(guide) BETWEEN 2 AND 30),
  status text NOT NULL CHECK (status IN ('active','done','skipped')), step smallint NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 30),
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, guide));

GRANT SELECT ON home_styles, work_speedups, guide_progress TO realm_app;
GRANT UPDATE (style) ON homes TO realm_app;
GRANT INSERT (kind, style), UPDATE (ends_at) ON home_works TO realm_app;
GRANT UPDATE (ends_at) ON developments TO realm_app;
GRANT INSERT ON work_speedups TO realm_app;
GRANT INSERT, UPDATE (status, step, updated_at) ON guide_progress TO realm_app;
