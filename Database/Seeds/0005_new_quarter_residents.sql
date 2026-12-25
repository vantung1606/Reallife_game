-- Forty residents of the new quarter, ten to a ward, each living in one of its occupied houses.
INSERT INTO npc_profiles(name, role, gender, appearance, clothing, home_location_id)
SELECT (CASE WHEN f THEN (ARRAY['Hạnh','Bích','Dung','Quyên','Vân','Thu','Loan','Diệp','Nhi','Hòa'])[1+n/2%10] ELSE (ARRAY['Bình','Cường','Đức','Hùng','Kiên','Nam','Quang','Thành','Việt','Toàn'])[1+n/2%10] END) || ' ' || (ARRAY['Đặng','Bùi','Đỗ','Hồ','Ngô','Dương','Lý'])[1+n%7],
  'civilian', CASE WHEN f THEN 'female' ELSE 'male' END,
  jsonb_build_object('body.height_cm', CASE WHEN f THEN 151 ELSE 162 END + n*5%19, 'body.weight_kg', CASE WHEN f THEN 45 ELSE 56 END + n*13%31, 'body.muscle', (n*5%8)/10.0,
    'skin.tone', (n*17%60)/100.0+0.1, 'skin.ageing', (n*29%90)/100.0, 'hair.style', CASE WHEN f THEN 2+n*5%7 ELSE (ARRAY[0,1,3])[1+n%3] END, 'hair.color_value', (n%7)*0.05,
    'face.nose_width', (n*3%11-5)/7.0, 'face.jaw_width', (n*8%11-5)/7.0, 'face.eye_size', (n*7%11-5)/8.0, 'face.lip_fullness', (n*4%11-5)/7.0, 'face.cheekbones', (n*9%11-5)/7.0),
  CASE WHEN f THEN ARRAY[(ARRAY['top_tee_f','top_blouse','top_sport_f'])[1+n%3], (ARRAY['bottom_jeans_f','bottom_sport_f','bottom_shorts_f'])[1+n/3%3], (ARRAY['shoes_02','shoes_05','shoes_01'])[1+n%3]]
       ELSE ARRAY[(ARRAY['top_polo','top_shirt','top_hoodie','top_jacket'])[1+n%4], (ARRAY['bottom_jeans','bottom_chino'])[1+n%2], (ARRAY['shoes_02','shoes_05','shoes_03'])[1+n%3]] END,
  h.location_id
FROM (SELECT n, n%2=0 AS f FROM generate_series(0,39) n) s
JOIN LATERAL (
  SELECT p.location_id FROM starter_plots sp JOIN land_parcels p ON p.id = sp.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets st ON st.id = l.street_id JOIN wards w ON w.id = st.ward_id
  WHERE sp.is_resident AND w.name = (ARRAY['Cổng Bắc','Xóm Thợ','Hồ Sen','Đồi Thông'])[1+s.n%4] ORDER BY p.parcel_code OFFSET s.n LIMIT 1) h ON true;
