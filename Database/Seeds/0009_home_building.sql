-- An ordinary shift pays 50 to 75 RC, so every level is a goal of its own.
INSERT INTO home_levels(level, name, description, price, minutes) VALUES
  (1, 'Nhà khởi đầu', 'Một tầng, bốn phòng, mái ngói và hiên trước.', 0, 0),
  (2, 'Nhà cải tạo', 'Nối thêm gian sau 29 m², thay ngói và sơn mới, có mái che sân sau.', 30000, 8),
  (3, 'Nhà đầy đủ tiện nghi', 'Xây tầng hai với hai phòng ngủ và ban công, có cầu thang trong nhà.', 90000, 16),
  (4, 'Nhà hiện đại', 'Mở rộng về phía sau, mái bằng, cửa kính lớn, ốp gỗ và đá.', 200000, 24),
  (5, 'Biệt thự', 'Ba tầng, sân thượng có giàn cây, cột đá và ban công kính.', 450000, 36)
ON CONFLICT DO NOTHING;
INSERT INTO household_items(code, name, description, reference_price) VALUES
  ('bed','Giường đôi','Giường gỗ óc chó, nệm dày. Ngủ để hồi thể lực.',34000), ('sofa','Ghế sofa','Sofa hai chỗ bọc vải. Có thể ngồi.',26000),
  ('dining','Bàn ăn','Bàn gỗ dài cho bốn người.',16000), ('tv','Tivi và kệ','Tivi 55 inch trên kệ gỗ thấp.',46000),
  ('desk','Bàn làm việc','Bàn có hộc tủ và máy tính.',24000), ('shelf','Kệ sách','Kệ gỗ năm tầng, đã có sách.',19000),
  ('cabinet','Tủ thấp','Tủ hai cánh để đồ lặt vặt.',9000), ('bench','Ghế băng','Ghế dài ba chỗ. Có thể ngồi.',11000), ('picture','Tranh treo','Tranh phong cảnh, treo sát tường.',4000)
ON CONFLICT DO NOTHING;
UPDATE household_items i SET category = v.category, sort_order = v.n FROM (VALUES
  ('sofa','living',1),('chair','living',2),('table','living',3),('tv','living',4),('bench','living',5),('rug','living',6),('singlebed','bedroom',7),('bed','bedroom',8),('wardrobe','bedroom',9),('cabinet','bedroom',10),
  ('kitchen','kitchen',11),('fridge','kitchen',12),('dining','kitchen',13),('basin','bathroom',14),('toilet','bathroom',15),('shower','bathroom',16),('desk','study',17),('shelf','study',18),('floorlamp','decor',19),('plant','decor',20),('picture','decor',21)
) v(code, category, n) WHERE v.code = i.code AND i.sort_order <> v.n;
