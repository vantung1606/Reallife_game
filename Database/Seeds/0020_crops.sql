-- What is picked in a garden. The price is what one piece brings when it is sold; shops do not have these.
INSERT INTO goods(code, name, about, kind, price, satiety, hydration, hygiene, mood, energy, raw, in_cafe, in_shop, sort_order) VALUES
('rau_muong','Rau muống','Một bó non xanh. Nấu ở bếp nhà mình.','food',150,0,0,0,0,0,true,false,false,21),
('ca_rot','Cà rốt','Nhổ lên còn thơm mùi đất, giòn ngọt.','food',300,9,4,0,2,2,false,false,false,22),
('bap_cai','Bắp cải','Cuộn chặt từng lớp lá. Nấu ở bếp nhà mình.','food',700,0,0,0,0,0,true,false,false,23),
('ca_chua','Cà chua','Đỏ mọng, cắn một miếng là chảy nước.','food',550,7,10,0,3,2,false,false,false,24),
('ot','Ớt','Nhỏ mà cay. Thêm vào nồi canh ở nhà.','food',500,0,0,0,0,0,true,false,false,25),
('ngo','Ngô','Bắp vàng đều hạt. Luộc ở bếp nhà mình.','food',1200,0,0,0,0,0,true,false,false,26),
('dau_tay','Dâu tây','Chín đỏ, ngọt lịm.','food',950,6,8,0,9,3,false,false,false,27),
('huong_duong','Hạt hướng dương','Rang lên cắn tí tách cả buổi.','food',2200,12,0,0,8,3,false,false,false,28),
('bi_do','Bí đỏ','To tròn, nặng tay. Nấu ở bếp nhà mình.','food',4500,0,0,0,0,0,true,false,false,29),
('dua_hau','Dưa hấu','Ruột đỏ, mát lạnh giữa trưa hè.','food',6500,16,34,0,10,6,false,false,false,30)
ON CONFLICT (code) DO NOTHING;
INSERT INTO crops(code, seed_price, minutes, moist, least, most, xp, min_level, sort_order) VALUES
('rau_muong',200,5,5,3,5,4,1,1),
('ca_rot',400,12,8,3,5,7,1,2),
('bap_cai',700,25,15,2,4,12,2,3),
('ca_chua',1000,45,20,4,7,18,3,4),
('ot',1200,60,25,5,9,22,4,5),
('ngo',1500,90,30,3,5,30,5,6),
('dau_tay',2200,120,30,5,9,40,6,7),
('huong_duong',2500,180,60,3,5,52,7,8),
('bi_do',3500,300,90,2,4,75,8,9),
('dua_hau',4500,480,120,2,4,110,10,10)
ON CONFLICT (code) DO NOTHING;
