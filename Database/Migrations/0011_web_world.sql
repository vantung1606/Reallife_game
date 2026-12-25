-- Web client: wearable items that have finished 3D assets, saved positions, proximity chat, and city pedestrians.
UPDATE appearance_parameters SET max_value = 10 WHERE key = 'hair.style';                                   -- 0-9 styles, 10 = shaved
UPDATE appearance_parameters SET max_value = 3 WHERE key IN ('hair.beard_style','hair.moustache_style');   -- density levels
UPDATE clothing_items SET is_starter = false;
INSERT INTO clothing_items(code, slot, name, reference_price, is_starter, asset_status) VALUES
('top_polo','top','Áo thun polo',18000,true,'final'),('top_jacket','top','Áo khoác nhẹ',55000,false,'final'),('top_shirt','top','Áo sơ mi',32000,true,'final'),
('top_hoodie','top','Áo thun trắng',42000,true,'final'),('top_layered','top','Áo khoác nhiều lớp',68000,false,'final'),('top_suit','top','Áo vest',220000,false,'final'),
('top_blouse','top','Áo kiểu nữ',30000,true,'final'),('top_tee_f','top','Áo thun nữ',18000,true,'final'),('top_sport_f','top','Áo thể thao nữ',26000,true,'final'),
('top_elegant_f','top','Áo công sở nữ',64000,true,'final'),('bottom_jeans','bottom','Quần jeans',35000,true,'final'),('bottom_chino','bottom','Quần kaki',38000,true,'final'),
('bottom_suit','bottom','Quần tây',90000,false,'final'),('bottom_jeans_f','bottom','Quần jeans nữ',36000,true,'final'),('bottom_shorts_f','bottom','Quần short',22000,true,'final'),
('bottom_sport_f','bottom','Quần thể thao nữ',28000,true,'final'),('bottom_skirt','bottom','Chân váy công sở',40000,true,'final'),('shoes_01','footwear','Giày da',75000,true,'final'),
('shoes_02','footwear','Giày thể thao',48000,true,'final'),('shoes_03','footwear','Giày cao cổ',82000,false,'final'),('shoes_05','footwear','Giày vải',39000,true,'final'),('hat_fedora','hat','Mũ phớt',45000,false,'final')
ON CONFLICT (code) DO UPDATE SET name = excluded.name, is_starter = excluded.is_starter, asset_status = excluded.asset_status;
INSERT INTO character_clothing(character_id, item_code) SELECT c.id, i.code FROM characters c CROSS JOIN clothing_items i WHERE i.is_starter ON CONFLICT DO NOTHING;

ALTER TABLE characters ADD COLUMN last_x double precision, ADD COLUMN last_z double precision,
  ADD CONSTRAINT ck_characters_position CHECK ((last_x IS NULL) = (last_z IS NULL));
GRANT UPDATE (last_x, last_z) ON characters TO realm_app;
GRANT INSERT ON chat_messages TO realm_app;

ALTER TABLE npc_profiles ADD COLUMN gender text NOT NULL DEFAULT 'unspecified' CHECK (gender IN ('female','male','unspecified')),
  ADD COLUMN appearance jsonb NOT NULL DEFAULT '{}', ADD COLUMN clothing text[] NOT NULL DEFAULT '{}';
INSERT INTO npc_profiles(name, role, gender, appearance, clothing)
SELECT (CASE WHEN f THEN (ARRAY['Lan','Mai','Hương','Thảo','Ngọc','Trang','Linh','Yến'])[1+n/2%8] ELSE (ARRAY['Minh','Tuấn','Hải','Dũng','Long','Khoa','Phúc','Sơn'])[1+n/2%8] END) || ' ' || (ARRAY['Nguyễn','Trần','Lê','Phạm','Hoàng','Vũ'])[1+n%6],
  'civilian', CASE WHEN f THEN 'female' ELSE 'male' END,
  jsonb_build_object('body.height_cm', CASE WHEN f THEN 153 ELSE 164 END + n*7%17, 'body.weight_kg', CASE WHEN f THEN 46 ELSE 58 END + n*11%27, 'body.muscle', (n*3%7)/10.0,
    'skin.tone', (n*13%60)/100.0+0.1, 'skin.ageing', (n*17%80)/100.0, 'hair.style', CASE WHEN f THEN 2+n*3%7 ELSE (ARRAY[0,1,3])[1+n%3] END, 'hair.color_value', (n%5)*0.05,
    'face.nose_width', (n*7%11-5)/7.0, 'face.jaw_width', (n*5%11-5)/7.0, 'face.eye_size', (n*3%11-5)/8.0, 'face.lip_fullness', (n*9%11-5)/7.0, 'face.cheekbones', (n*4%11-5)/7.0),
  CASE WHEN f THEN ARRAY[(ARRAY['top_blouse','top_tee_f','top_elegant_f'])[1+n%3], (ARRAY['bottom_jeans_f','bottom_skirt','bottom_sport_f'])[1+n/3%3], (ARRAY['shoes_02','shoes_01','shoes_05'])[1+n%3]]
       ELSE ARRAY[(ARRAY['top_shirt','top_jacket','top_suit','top_layered','top_polo'])[1+n%5], CASE WHEN n%5=2 THEN 'bottom_suit' ELSE (ARRAY['bottom_jeans','bottom_chino'])[1+n%2] END, (ARRAY['shoes_01','shoes_02','shoes_03'])[1+n%3]] END
FROM (SELECT n, n%2=0 AS f FROM generate_series(0,39) n) s;
