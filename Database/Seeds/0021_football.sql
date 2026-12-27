-- The football shop and the pitches. Prices are changed here only; the codes are the garments and balls of WebClient/src/football/kit.ts.
INSERT INTO football_goods(code, kind, name, about, price, rent, rent_minutes, min_level, sort_order) VALUES
('bong_tieu_chuan','ball','Bóng tiêu chuẩn','Ngũ giác đen, lục giác trắng. Nảy đều, dễ chơi.',9000,500,120,1,1),
('bong_tap','ball','Bóng tập','Hai màu cam và kem, nhìn rõ lúc chiều tối.',6000,300,120,1,2),
('bong_co_dien','ball','Bóng cổ điển','Da nâu may tay từng múi như thời xưa.',11000,600,120,1,3),
('bong_nhieu_mau','ball','Bóng nhiều màu','Mỗi mảng một màu kẹo ngọt.',13000,700,120,1,4),
('bong_cao_cap','ball','Bóng cao cấp','Vân sóng xanh, bề mặt nhám bám chân.',32000,1500,120,2,5),
('bong_su_kien','ball','Bóng lễ hội','Hoa đào và sao vàng trên nền đỏ.',38000,1800,120,3,6),
('bong_dac_biet','ball','Bóng Ngân Hà','Nền tím đậm, đốm sao li ti, viền vàng.',48000,2200,120,5,7),
('ao_bong_da','shirt','Áo đấu','Vải mát, cổ tim, sọc vai. Màu theo đội, số do bạn chọn.',9500,900,120,1,11),
('ao_thu_mon','keeper','Áo thủ môn','Tay dài, có đệm khuỷu. Mặc khi đứng khung thành.',12000,1100,120,1,12),
('ao_tap','bib','Áo tập','Áo ba lỗ mỏng nhẹ mặc khi tập.',5500,400,120,1,13),
('quan_bong_da','shorts','Quần đấu','Ống rộng, viền hai bên, chạy không vướng.',6000,500,120,1,14),
('tat_bong_da','socks','Tất dài','Cao tới gối, hai vạch ở cổ tất.',2500,200,120,1,15),
('giay_san_co','boots','Giày sân cỏ nhân tạo','Đinh dăm bám cỏ, mũi êm.',24000,2000,120,1,21),
('giay_futsal','boots','Giày futsal','Đế bằng, gọn nhẹ.',21000,1800,120,1,22),
('giay_tap','boots','Giày tập','Bền và êm cho buổi tập.',15000,1200,120,1,23),
('gang_thu_mon','gloves','Găng thủ môn','Lòng găng mút dày, cổ quấn chắc.',11000,900,120,1,31),
('bang_doi_truong','band','Băng đội trưởng','Đeo ở tay trái, ai cũng biết hỏi ai.',2000,NULL,NULL,2,32),
('bang_co_tay','wrist','Băng cổ tay','Thấm mồ hôi, màu theo đội.',1500,NULL,NULL,1,33),
('binh_nuoc','bottle','Bình nước','Để ở ghế biên khi bạn đá.',1800,NULL,NULL,1,34),
('tui_the_thao','bag','Túi thể thao','Đựng vừa giày, bóng và áo. Để ở ghế biên khi bạn đá.',13000,NULL,NULL,1,35)
ON CONFLICT (code) DO UPDATE SET kind = excluded.kind, name = excluded.name, about = excluded.about, price = excluded.price, rent = excluded.rent, rent_minutes = excluded.rent_minutes, min_level = excluded.min_level, sort_order = excluded.sort_order;
INSERT INTO pitches(id, name, about) VALUES (0,'Sân 1','Cạnh lối từ đại lộ, khán đài nhìn trọn sân.'), (1,'Sân 2','Phía đông, gần quầy nước và cửa hàng.') ON CONFLICT (id) DO UPDATE SET name = excluded.name, about = excluded.about;
INSERT INTO pitch_rates(minutes, price) VALUES (30,4000), (60,7000), (90,10000), (120,12500) ON CONFLICT (minutes) DO UPDATE SET price = excluded.price;
