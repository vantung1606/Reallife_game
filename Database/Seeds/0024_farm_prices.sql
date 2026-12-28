-- What grows on farms and what everything costs there, in cents. Managers change these numbers in the admin pages, so a row that exists is never overwritten.
INSERT INTO farm_crops(code, name, about, family, rarity, min_level, seed_price, price, minutes, moist, least, most, xp, harvests, again, bugs, sort_order) VALUES
('rau_muong','Rau muống','Mọc nhanh như thổi, cắt rồi lại lên lứa nữa.','rau',1,1,150,200,4,3,2,4,2,2,1,0,1),
('cai_xanh','Cải xanh','Lá to xanh mướt, hơi cay nhẹ, nấu canh rất ngon.','rau',1,1,200,260,8,5,2,4,3,1,0,10,2),
('xa_lach','Xà lách','Cuộn từng lớp lá giòn, ưa mát và ưa nước.','rau',1,2,280,300,14,8,2,5,4,1,0,10,3),
('ca_rot','Cà rốt','Củ cam ngọt nằm dưới đất, chỉ thấy chùm lá phía trên.','rau',1,2,350,350,22,12,3,5,6,1,0,5,4),
('cu_cai','Củ cải','Củ trắng muốt đội đất nhô lên khi già.','rau',1,3,420,420,32,16,3,5,8,1,0,5,5),
('khoai_tay','Khoai tây','Bụi lá hoa trắng, dưới gốc là cả chùm củ.','rau',2,4,600,500,55,24,3,6,11,1,0,10,6),
('ca_chua','Cà chua','Leo giàn, quả xanh rồi vàng rồi đỏ, hái được nhiều lứa.','rau',2,4,1100,650,80,32,2,4,11,3,34,20,7),
('dua_leo','Dưa leo','Dây leo giàn hoa vàng, quả lủng lẳng hái mỗi ngày.','rau',2,6,1400,700,100,40,2,5,13,4,40,20,8),
('dua_hau','Dưa hấu','Dây bò kín đất, mỗi ô cho vài quả to vằn xanh.','qua',2,6,2600,1400,200,70,5,9,34,1,0,20,9),
('dau_tay','Dâu tây','Bụi thấp, hoa trắng, quả đỏ thơm lừng.','qua',3,8,3200,1500,160,55,2,4,24,4,66,25,10),
('chuoi','Chuối','Thân giả cao, lá lớn như chiếc quạt, trổ cả buồng.','qua',3,10,5200,1700,320,110,4,7,48,3,140,15,11),
('cam','Cam','Tán tròn, hoa trắng thơm, quả vàng cam sai trĩu.','qua',3,12,7500,2000,440,150,4,7,58,4,190,25,12),
('xoai','Xoài','Cây tán rộng lá dài, quả vàng treo từng chùm.','qua',4,15,10500,2500,600,200,4,7,78,4,260,25,13),
('thanh_long','Thanh long','Xương rồng leo trụ, hoa nở đêm, quả hồng rực.','qua',4,18,13500,3000,720,240,4,7,94,5,300,15,14),
('nho','Nho','Leo giàn gỗ, lá xòe, quả tím mọng từng chùm.','qua',4,20,17000,3700,840,280,4,7,112,5,350,30,15),
('ca_phe','Cà phê','Cành ngang phủ hoa trắng rồi chín đỏ từng chuỗi.','congnghiep',4,22,23000,5000,1000,340,4,6,140,4,420,30,16),
('ca_cao','Ca cao','Quả to mọc thẳng từ thân, đổi từ xanh sang nâu đỏ.','congnghiep',4,25,32000,7000,1240,420,3,6,185,4,520,30,17),
('ho_tieu','Hồ tiêu','Dây bám trụ cao, chuỗi hạt xanh chuyển đỏ.','congnghiep',5,28,42000,9000,1440,480,3,6,235,4,600,35,18),
('sau_rieng','Sầu riêng','Cây lớn chậm, quả gai nặng trĩu, đắt nhất vườn.','quy',5,29,90000,26000,2160,700,2,4,520,3,900,30,19),
('nhan_sam','Nhân sâm','Lá xòe năm nhánh, chùm hạt đỏ, củ hình người. Lớn rất chậm.','quy',5,30,80000,62000,2880,900,3,5,1400,1,0,15,20)
ON CONFLICT (code) DO NOTHING;
INSERT INTO farm_land_prices(kind, name, price, min_level, sort_order) VALUES
('khoi_dau','Khu khởi đầu',0,1,1), ('mo_rong_1','Khu mở rộng 1',50000,2,2), ('mo_rong_2','Khu mở rộng 2',120000,4,3), ('mo_rong_3','Khu mở rộng 3',250000,7,4), ('cao_cap','Khu cao cấp',600000,12,5),
('canh_dong_rau','Cánh đồng rau',480000,8,6), ('canh_dong_qua','Cánh đồng cây ăn quả',700000,12,7), ('canh_dong_congnghiep','Cánh đồng cây công nghiệp',950000,18,8), ('canh_dong_quy','Cánh đồng cây cao cấp',1300000,24,9)
ON CONFLICT (kind) DO NOTHING;
INSERT INTO farm_work_prices(kind, level, price, minutes, min_level) VALUES
('nha_kho',1,40000,4,3), ('nha_kho',2,110000,12,9), ('nha_kho',3,260000,30,17), ('gieng',1,30000,3,2), ('gieng',2,90000,10,8), ('gieng',3,220000,24,16), ('be_nuoc',1,90000,8,6),
('nha_kinh',1,240000,20,10), ('nha_kinh',2,520000,45,20), ('quay_ban',1,60000,6,5), ('quay_ban',2,160000,16,12), ('quay_ban',3,360000,32,21), ('hang_rao',1,35000,4,3), ('hang_rao',2,140000,14,13),
('cong',1,45000,5,4), ('cong',2,180000,18,14), ('nghi_ngoi',1,50000,6,5), ('nghi_ngoi',2,150000,15,11), ('nghi_ngoi',3,340000,30,19), ('bu_nhin',1,6000,0,1), ('bon_hoa',1,4000,0,1)
ON CONFLICT (kind, level) DO NOTHING;
