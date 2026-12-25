-- Idempotent reference data (every environment).
INSERT INTO roles VALUES ('player','Người chơi'),('moderator','Điều hành cộng đồng'),('admin','Quản trị hệ thống') ON CONFLICT DO NOTHING;
INSERT INTO appearance_parameters(key,category,unit,min_value,max_value,default_value,step) VALUES
('face.head_shape','face','blend',-1,1,0,0.05),('face.forehead','face','blend',-1,1,0,0.05),('face.brow_height','face','blend',-1,1,0,0.05),
('face.brow_thickness','face','blend',-1,1,0,0.05),('face.eye_size','face','blend',-1,1,0,0.05),('face.eye_spacing','face','blend',-1,1,0,0.05),
('face.eye_tilt','face','blend',-1,1,0,0.05),('face.nose_width','face','blend',-1,1,0,0.05),('face.nose_length','face','blend',-1,1,0,0.05),
('face.mouth_width','face','blend',-1,1,0,0.05),('face.lip_fullness','face','blend',-1,1,0,0.05),('face.chin','face','blend',-1,1,0,0.05),
('face.jaw_width','face','blend',-1,1,0,0.05),('face.cheekbones','face','blend',-1,1,0,0.05),('face.ear_size','face','blend',-1,1,0,0.05),
('skin.tone','skin','ratio',0,1,0.4,0.01),('skin.undertone','skin','blend',-1,1,0,0.05),('skin.freckles','skin','ratio',0,1,0,0.05),('skin.ageing','skin','ratio',0,1,0,0.05),
('hair.style','hair','index',0,31,0,1),('hair.color_hue','hair','degree',0,359,25,1),('hair.color_value','hair','ratio',0,1,0.15,0.01),('hair.beard_style','hair','index',0,15,0,1),('hair.moustache_style','hair','index',0,15,0,1),
('body.height_cm','body','cm',145,205,168,1),('body.weight_kg','body','kg',40,150,62,1),('body.shoulder_ratio','body','ratio',0.85,1.15,1,0.01),
('body.chest_ratio','body','ratio',0.85,1.2,1,0.01),('body.waist_ratio','body','ratio',0.8,1.25,1,0.01),('body.hip_ratio','body','ratio',0.85,1.2,1,0.01),
('body.arm_ratio','body','ratio',0.94,1.06,1,0.01),('body.leg_ratio','body','ratio',0.94,1.06,1,0.01),('body.muscle','body','ratio',0,1,0.3,0.05),('body.posture','body','blend',-1,1,0,0.05)
ON CONFLICT DO NOTHING;
INSERT INTO stat_definitions VALUES
('stamina','fitness','Sức bền','stored','point',0,100,50,'Chạy và tập luyện','Nghỉ tập nhiều ngày','Thời gian sprint tối đa'),
('speed','fitness','Tốc độ','stored','point',0,100,40,'Tập chạy','Nghỉ tập nhiều ngày','Hệ số tốc độ chạy, giới hạn ở server'),
('energy','fitness','Thể lực','stored','percent',0,100,100,'Ăn, uống, ngủ','Lao động, vận động','Dưới 20: không sprint, giảm năng suất'),
('health','fitness','Sức khỏe','stored','percent',0,100,100,'Điều trị, nghỉ ngơi','Tai nạn, bị tấn công','Bằng 0: gọi cấp cứu'),
('communication','skill','Giao tiếp','stored','point',0,100,10,'Trò chuyện, đàm phán','Không giảm','Mở lựa chọn hội thoại'),
('driving','skill','Lái xe','stored','point',0,100,0,'Lái xe an toàn','Gây tai nạn','Điều kiện cấp bằng lái'),
('cooking','skill','Nấu ăn','stored','point',0,100,5,'Nấu món ăn','Không giảm','Chất lượng món ăn'),
('repair','skill','Sửa chữa','stored','point',0,100,0,'Sửa đồ vật','Không giảm','Tỷ lệ sửa thành công'),
('reputation','social','Danh tiếng','stored','point',-1000,1000,0,'Giúp đỡ, tổ chức sự kiện','Vi phạm bị kết luận','Phản ứng của NPC, điều kiện ứng cử'),
('credibility','social','Uy tín','stored','point',0,100,50,'Hoàn thành hợp đồng, trả nợ','Quá hạn nợ, lừa đảo','Hạn mức vay'),
('career_xp','career','Kinh nghiệm nghề','stored','xp',0,10000000,0,'Hoàn thành ca làm','Không giảm','Cấp độ nghề và lương'),
('cash','finance','Số dư ví','derived','rc_cent',0,NULL,0,'Giao dịch vào ví','Giao dịch ra khỏi ví','Khả năng chi trả'),
('debt','finance','Khoản nợ','derived','rc_cent',0,NULL,0,'Vay tiền','Trả nợ','Giảm hạn mức vay'),
('unpaid_fines','legal','Tiền phạt chưa nộp','derived','rc_cent',0,NULL,0,'Bị phạt','Nộp phạt, kháng nghị thành công','Hạn chế dịch vụ công'),
('convictions','legal','Số vi phạm bị kết luận','derived','count',0,NULL,0,'Bị kết luận vi phạm','Không giảm','Điều kiện ứng cử')
ON CONFLICT DO NOTHING;
INSERT INTO clothing_items(code,slot,name,reference_price,is_starter) VALUES
('top_tshirt_white','top','Áo thun trắng',15000,true),('top_shirt_blue','top','Áo sơ mi xanh',32000,false),('bottom_jeans','bottom','Quần jeans',35000,true),
('dress_summer','dress','Váy mùa hè',42000,false),('shoes_sneaker','footwear','Giày thể thao',48000,true),('sandals_basic','footwear','Dép quai ngang',9000,true),
('hat_cap','hat','Mũ lưỡi trai',12000,false),('glasses_round','glasses','Kính tròn',18000,false),('watch_steel','watch','Đồng hồ thép',150000,false),
('necklace_silver','jewelry','Dây chuyền bạc',90000,false),('backpack_city','backpack','Balo thành phố',40000,false),('scarf_wool','accessory','Khăn len',14000,false) ON CONFLICT DO NOTHING;
INSERT INTO ledger_accounts(kind,code,min_balance) VALUES ('issuance','ISSUANCE',-10000000000000),('treasury','CITY_TREASURY',0),('bank_reserve','BANK_RESERVE',0) ON CONFLICT DO NOTHING;
INSERT INTO taxes(code,name,rate_bps) VALUES ('property_transfer','Thuế chuyển nhượng bất động sản',200),('income','Thuế thu nhập',1000),('sales','Thuế bán hàng',500) ON CONFLICT DO NOTHING;
INSERT INTO zoning_rules VALUES
('R1','Nhà ở thấp tầng','residential',4,60,true),('R2','Chung cư','residential',25,50,true),('C1','Thương mại trung tâm','commercial',40,70,true),
('I1','Công nghiệp','industrial',6,65,true),('A1','Nông nghiệp','agricultural',2,10,true),('P1','Công trình công cộng','public',15,60,false) ON CONFLICT DO NOTHING;
INSERT INTO laws(code,title,description,severity,min_fine,max_fine,max_detention_minutes) VALUES
('TRF-01','Vi phạm giao thông','Vượt đèn đỏ, chạy quá tốc độ, đi sai làn',1,5000,50000,0),('ORD-01','Gây rối trật tự','Quấy rối nơi công cộng',2,10000,80000,5),
('TRS-01','Xâm nhập trái phép','Vào tài sản riêng khi không được phép',2,10000,100000,5),('VND-01','Phá hoại tài sản','Làm hư hại tài sản; phải bồi thường',3,20000,200000,10),
('THF-01','Trộm cắp','Lấy vật phẩm của người khác; vật phẩm được hoàn trả khi kết luận',3,30000,300000,15),('FRD-01','Lừa đảo giao dịch','Gian dối trong hợp đồng',4,50000,1000000,20),
('AST-01','Tấn công','Gây thương tích cho nhân vật khác',4,50000,500000,30) ON CONFLICT DO NOTHING;
INSERT INTO government_offices(code,title,is_elected,term_days,powers) VALUES
('mayor','Thị trưởng',true,30,'{propose_policy,propose_zoning,host_city_event}'),('council','Hội đồng thành phố',true,30,'{vote_policy,vote_zoning}'),
('land_registrar','Đăng ký đất đai (NPC)',false,NULL,'{record_transfer}'),('chief_judge','Chánh án (NPC)',false,NULL,'{judge_case,judge_appeal}') ON CONFLICT DO NOTHING;
INSERT INTO system_configs VALUES ('starting_grant_cents','500000','Tiền khởi đầu, cấp một lần cho mỗi tài khoản (không phải mỗi nhân vật)') ON CONFLICT DO NOTHING;
