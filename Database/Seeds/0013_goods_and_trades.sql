INSERT INTO goods(code, name, about, kind, price, satiety, hydration, hygiene, mood, energy, raw, in_cafe, in_shop, sort_order) VALUES
('banh_mi','Bánh mì thịt','Vỏ giòn, đủ thịt và rau.','food',900,38,0,0,5,8,false,true,true,1),
('com_hop','Cơm hộp','Một bữa đầy đủ, ăn lúc nào cũng được.','food',1400,60,5,0,4,15,false,false,true,2),
('xoi','Xôi mặn','Gói xôi nóng, no lâu.','food',800,42,0,0,4,8,false,true,false,3),
('trai_cay','Trái cây','Hộp trái cây cắt sẵn.','food',700,16,18,0,5,4,false,true,true,4),
('banh_ngot','Bánh ngọt','Một miếng cho vui miệng.','food',850,18,0,0,14,4,false,true,false,5),
('nuoc_suoi','Nước suối','Chai 500 ml.','drink',250,0,40,0,0,0,false,true,true,6),
('tra_da','Trà đá','Mát và rẻ.','drink',200,0,32,0,2,0,false,true,false,7),
('ca_phe','Cà phê sữa đá','Tỉnh táo hơn hẳn.','drink',700,2,20,0,8,18,false,true,false,8),
('nuoc_cam','Nước cam','Nước ép, không thêm đường.','drink',650,4,34,0,5,6,false,true,true,9),
('khan_uot','Khăn ướt','Lau sạch mặt và tay khi ở xa nhà.','care',300,0,0,22,0,0,false,false,true,10),
('thuc_pham','Túi thực phẩm','Rau, thịt, gạo cho một bữa. Nấu ở bếp nhà mình.','food',800,0,0,0,0,0,true,false,true,11)
ON CONFLICT (code) DO NOTHING;
INSERT INTO job_types(code, title, hourly_wage, tasks, task_seconds, energy_cost, skill_key, min_level, about) VALUES
('courier','Người giao hàng',6200,4,2,20,'driving',1,'Nhận hàng ở quán, siêu thị hoặc bưu điện rồi mang tới tận cửa. Đi bộ hay lái xe đều được, giao đúng giờ có thưởng.') ON CONFLICT (code) DO NOTHING;
UPDATE job_types t SET min_level = v.level, about = v.about FROM (VALUES
('nurse_aide',4,'Chăm sóc giường bệnh theo phiếu, đúng thứ tự.'), ('office',1,'Đối chiếu số liệu, tìm dòng nhập sai.'), ('tutor',3,'Chấm bài toán của học sinh.'), ('packer',1,'Soạn đơn hàng đúng món, đúng số lượng.'),
('clerk',1,'Xếp hồ sơ theo số.'), ('mail_sorter',1,'Bỏ thư vào ô của đúng phường.'), ('stocker',1,'Đưa hàng về đúng kệ.'), ('barista',1,'Pha đồ uống theo công thức, đúng thứ tự.')) v(code, level, about) WHERE v.code = t.code AND t.about = '';
