-- People of many kinds: whole face types, a little asymmetry, the size of the head, more hair styles, and a wardrobe for this climate. Shapes come from Tools/art/wardrobe.mjs.
INSERT INTO appearance_parameters(key,category,unit,min_value,max_value,default_value,step) VALUES
('face.type','face','index',0,11,0,1),('face.asymmetry','face','blend',-1,1,0,0.05),('body.head_ratio','body','ratio',0.92,1.08,1,0.01) ON CONFLICT DO NOTHING;
UPDATE appearance_parameters SET max_value = 25 WHERE key = 'hair.style';   -- 0-9 the first styles, 10 shaved, 11-25 the later ones
INSERT INTO clothing_items(code, slot, name, reference_price, is_starter, asset_status) VALUES
('top_tee_white','top','Áo thun trắng',12000,true,'final'),
('top_tee_black','top','Áo thun đen',12000,true,'final'),
('top_tee_navy','top','Áo thun xanh than',12000,true,'final'),
('top_tee_red','top','Áo thun đỏ gạch',12000,true,'final'),
('top_tee_sage','top','Áo thun xanh lá nhạt',12000,true,'final'),
('top_tee_f_cream','top','Áo thun nữ dáng rộng kem',12000,true,'final'),
('top_tee_f_pink','top','Áo thun nữ dáng rộng hồng',12000,true,'final'),
('top_tee_f_grey','top','Áo thun nữ dáng rộng xám',12000,true,'final'),
('top_polo_green','top','Áo polo đồng phục xanh',18000,true,'final'),
('top_polo_blue','top','Áo polo xanh dương',18000,true,'final'),
('top_polo_white','top','Áo polo trắng',18000,true,'final'),
('top_shirt_white','top','Sơ mi bỏ ngoài trắng',28000,true,'final'),
('top_shirt_sky','top','Sơ mi bỏ ngoài xanh nhạt',28000,true,'final'),
('top_shirt_olive','top','Sơ mi bỏ ngoài rêu',28000,true,'final'),
('top_office_white','top','Sơ mi cà vạt trắng',34000,true,'final'),
('top_office_blue','top','Sơ mi cà vạt xanh nhạt',34000,true,'final'),
('top_hoodie_grey','top','Áo nỉ có mũ xám',38000,true,'final'),
('top_hoodie_black','top','Áo nỉ có mũ đen',38000,true,'final'),
('top_sunjacket_lilac','top','Áo chống nắng tím nhạt',22000,true,'final'),
('top_sunjacket_mint','top','Áo chống nắng xanh bạc hà',22000,true,'final'),
('top_sunjacket_beige','top','Áo chống nắng be',22000,true,'final'),
('top_raincoat_yellow','top','Áo mưa vàng',9000,true,'final'),
('top_raincoat_blue','top','Áo mưa xanh',9000,true,'final'),
('top_sweater_wine','top','Áo len đỏ rượu',42000,true,'final'),
('top_sweater_oat','top','Áo len yến mạch',42000,true,'final'),
('top_tank_white','top','Áo ba lỗ trắng',8000,true,'final'),
('top_tank_navy','top','Áo ba lỗ xanh than',8000,true,'final'),
('top_sleeveless_white','top','Sơ mi sát nách trắng',19000,true,'final'),
('top_sleeveless_coral','top','Sơ mi sát nách san hô',19000,true,'final'),
('top_aodai_white','top','Áo dài trắng',95000,true,'final'),
('top_aodai_red','top','Áo dài đỏ',95000,true,'final'),
('top_aodai_blue','top','Áo dài xanh ngọc',95000,true,'final'),
('top_aodai_violet','top','Áo dài tím Huế',95000,true,'final'),
('bottom_classic_indigo','bottom','Quần jean ống đứng chàm',36000,true,'final'),
('bottom_classic_black','bottom','Quần jean ống đứng đen',36000,true,'final'),
('bottom_worn_khaki','bottom','Quần vải thô kaki',30000,true,'final'),
('bottom_worn_grey','bottom','Quần vải thô xám',30000,true,'final'),
('bottom_trouser_black','bottom','Quần âu đen',42000,true,'final'),
('bottom_trouser_navy','bottom','Quần âu xanh đen',42000,true,'final'),
('bottom_shorts_khaki','bottom','Quần short lửng kaki',18000,true,'final'),
('bottom_shorts_black','bottom','Quần short lửng đen',18000,true,'final'),
('bottom_skinny_blue','bottom','Quần jean ôm nữ xanh',36000,true,'final'),
('bottom_skinny_black','bottom','Quần jean ôm nữ đen',36000,true,'final'),
('bottom_wide_white','bottom','Quần ống rộng trắng',29000,true,'final'),
('bottom_wide_black','bottom','Quần ống rộng đen',29000,true,'final'),
('bottom_wide_tan','bottom','Quần ống rộng nâu nhạt',29000,true,'final'),
('bottom_fullskirt_brown','bottom','Chân váy dài nâu',33000,true,'final'),
('bottom_fullskirt_navy','bottom','Chân váy dài xanh than',33000,true,'final'),
('dress_shift_black','dress','Đầm suông đen',46000,true,'final'),
('dress_shift_blue','dress','Đầm suông xanh thiên thanh',46000,true,'final'),
('dress_shift_rose','dress','Đầm suông hồng đất',46000,true,'final'),
('dress_sundress_violet','dress','Váy hoa dáng xòe tím',48000,true,'final'),
('shoes_boots_brown','footwear','Giày da cổ thấp nâu',88000,true,'final'),
('shoes_boots_black','footwear','Giày da cổ thấp đen',88000,true,'final'),
('shoes_flats_black','footwear','Giày búp bê đen',26000,true,'final'),
('shoes_flats_nude','footwear','Giày búp bê da',26000,true,'final'),
('hat_cap_black','hat','Mũ lưỡi trai đen',9000,true,'final'),
('hat_cap_red','hat','Mũ lưỡi trai đỏ',9000,true,'final'),
('hat_cap_white','hat','Mũ lưỡi trai trắng',9000,true,'final'),
('hat_conical_straw','hat','Nón lá',4000,true,'final'),
('hat_helmet_white','hat','Mũ bảo hiểm trắng',21000,true,'final'),
('hat_helmet_red','hat','Mũ bảo hiểm đỏ',21000,true,'final'),
('hat_helmet_blue','hat','Mũ bảo hiểm xanh',21000,true,'final')
ON CONFLICT (code) DO UPDATE SET name = excluded.name, is_starter = excluded.is_starter, asset_status = excluded.asset_status;
INSERT INTO character_clothing(character_id, item_code) SELECT c.id, i.code FROM characters c CROSS JOIN clothing_items i WHERE i.is_starter AND i.asset_status = 'final' ON CONFLICT DO NOTHING;

-- Residents dress and wear their hair by age and work. Everything is drawn from their own id, so each one stays the same person.
CREATE FUNCTION pg_temp.pull(id uuid, salt text) RETURNS float8 LANGUAGE sql IMMUTABLE AS $$ SELECT ((get_byte(h, 0) * 65536 + get_byte(h, 1) * 256 + get_byte(h, 2)) / 16777216.0)::float8 FROM (SELECT decode(md5(id::text || '#' || salt), 'hex') AS h) x $$;
CREATE FUNCTION pg_temp.pick(list text[], id uuid, salt text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT list[1 + floor(pg_temp.pull(id, salt) * array_length(list, 1))::int] $$;
WITH who AS (SELECT id, gender = 'female' AS f, coalesce((appearance->>'skin.ageing')::float8, 0.3) AS age, pg_temp.pull(id, 'style') AS style, pg_temp.pull(id, 'hat') AS hat FROM npc_profiles WHERE role = 'civilian'),
dress AS (SELECT id, f, age, hat,
  CASE WHEN f AND style < 0.07 THEN ARRAY[pg_temp.pick(ARRAY['top_aodai_white','top_aodai_red','top_aodai_blue','top_aodai_violet'], id, 'top'), pg_temp.pick(ARRAY['bottom_wide_white','bottom_wide_white','bottom_wide_black'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_flats_nude','shoes_flats_black'], id, 'shoes')]
    WHEN f AND style < 0.24 THEN ARRAY[pg_temp.pick(ARRAY['dress_shift_black','dress_shift_blue','dress_shift_rose','dress_sundress_violet'], id, 'top'), pg_temp.pick(ARRAY['shoes_flats_nude','shoes_flats_black'], id, 'shoes')]
    WHEN f AND style < 0.36 THEN ARRAY[pg_temp.pick(ARRAY['top_elegant_f','top_blouse','top_sleeveless_white'], id, 'top'), pg_temp.pick(ARRAY['bottom_skirt','bottom_wide_black','bottom_wide_tan'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_flats_black','shoes_01'], id, 'shoes')]
    WHEN f AND style < 0.48 THEN ARRAY[pg_temp.pick(ARRAY['top_sunjacket_lilac','top_sunjacket_mint','top_sunjacket_beige'], id, 'top'), pg_temp.pick(ARRAY['bottom_wide_black','bottom_skinny_blue','bottom_skinny_black'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_02','shoes_05'], id, 'shoes')]
    WHEN f AND age > 0.6 THEN ARRAY[pg_temp.pick(ARRAY['top_tee_f_cream','top_tee_f_pink','top_tee_f_grey','top_blouse','top_sweater_oat'], id, 'top'), pg_temp.pick(ARRAY['bottom_wide_black','bottom_wide_tan','bottom_fullskirt_brown','bottom_fullskirt_navy'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_flats_black','shoes_flats_nude','shoes_05'], id, 'shoes')]
    WHEN f THEN ARRAY[pg_temp.pick(ARRAY['top_tee_f_cream','top_tee_f_pink','top_tee_f_grey','top_sleeveless_white','top_sleeveless_coral','top_blouse','top_hoodie_grey','top_sweater_wine','top_polo_white'], id, 'top'), pg_temp.pick(ARRAY['bottom_skinny_blue','bottom_skinny_black','bottom_skinny_blue','bottom_wide_white','bottom_wide_tan','bottom_wide_black','bottom_fullskirt_navy'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_02','shoes_05','shoes_flats_nude','shoes_flats_black'], id, 'shoes')]
    WHEN style < 0.05 THEN ARRAY['top_suit','bottom_suit','shoes_01']
    WHEN style < 0.19 THEN ARRAY[pg_temp.pick(ARRAY['top_office_white','top_office_blue'], id, 'top'), pg_temp.pick(ARRAY['bottom_trouser_black','bottom_trouser_navy'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_boots_black','shoes_boots_brown','shoes_01'], id, 'shoes')]
    WHEN style < 0.27 THEN ARRAY['top_polo_green', pg_temp.pick(ARRAY['bottom_trouser_black','bottom_worn_khaki'], id, 'bottom'), 'shoes_02']
    WHEN style < 0.42 THEN ARRAY[pg_temp.pick(ARRAY['top_tank_white','top_tank_navy','top_tee_white','top_tee_black','top_tee_sage'], id, 'top'), pg_temp.pick(ARRAY['bottom_shorts_khaki','bottom_shorts_black'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_02','shoes_05'], id, 'shoes')]
    WHEN age > 0.6 THEN ARRAY[pg_temp.pick(ARRAY['top_shirt_white','top_shirt_sky','top_shirt_olive','top_polo_blue','top_shirt'], id, 'top'), pg_temp.pick(ARRAY['bottom_trouser_black','bottom_trouser_navy','bottom_worn_khaki','bottom_worn_grey'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_01','shoes_boots_brown','shoes_05'], id, 'shoes')]
    ELSE ARRAY[pg_temp.pick(ARRAY['top_tee_white','top_tee_black','top_tee_navy','top_tee_red','top_tee_sage','top_polo_blue','top_polo_white','top_shirt_white','top_shirt_sky','top_shirt_olive','top_hoodie_grey','top_hoodie_black','top_jacket'], id, 'top'), pg_temp.pick(ARRAY['bottom_classic_indigo','bottom_classic_black','bottom_worn_khaki','bottom_worn_grey','bottom_classic_indigo'], id, 'bottom'), pg_temp.pick(ARRAY['shoes_02','shoes_05','shoes_02','shoes_boots_brown'], id, 'shoes')] END AS clothing FROM who)
UPDATE npc_profiles n SET
  clothing = d.clothing || CASE WHEN d.f AND d.hat < CASE WHEN d.age > 0.55 THEN 0.22 ELSE 0.05 END THEN ARRAY['hat_conical_straw'] WHEN NOT d.f AND d.hat < 0.12 THEN ARRAY[pg_temp.pick(ARRAY['hat_cap_black','hat_cap_red','hat_cap_white'], d.id, 'cap')] ELSE ARRAY[]::text[] END,
  appearance = n.appearance || jsonb_build_object(
    'face.type', floor(pg_temp.pull(d.id, 'face') * 12)::int, 'face.asymmetry', round((pg_temp.pull(d.id, 'asym') * 1.6 - 0.8)::numeric, 2), 'body.head_ratio', round((0.97 + pg_temp.pull(d.id, 'head') * 0.06)::numeric, 2),
    'hair.style', CASE WHEN d.f AND d.age > 0.6 THEN pg_temp.pick(ARRAY['22','22','20','17','18','5'], d.id, 'hair') WHEN d.f THEN pg_temp.pick(ARRAY['19','20','21','21','21','22','23','24','24','25','18','7','6'], d.id, 'hair')
      WHEN d.age > 0.6 THEN pg_temp.pick(ARRAY['13','15','16','11','10','0'], d.id, 'hair') ELSE pg_temp.pick(ARRAY['11','12','13','14','14','15','16','17','1','0','3'], d.id, 'hair') END::int,
    'body.weight_kg', round((CASE WHEN d.f THEN 20.6 ELSE 22.2 END * ((n.appearance->>'body.height_cm')::numeric / 100) ^ 2 * (0.82 + 0.2 * (pg_temp.pull(d.id, 'w1') + pg_temp.pull(d.id, 'w2'))::numeric + 0.22 * (pg_temp.pull(d.id, 'w3') ^ 5)::numeric + 0.1 * d.age::numeric))))
FROM dress d WHERE d.id = n.id;
