-- Clothes of the seasons, which only badges bring, and the set Ngân Hà of the VIP shop. The same as the later pieces in WebClient/src/people/wardrobe.ts and collections.ts; a test compares both.
INSERT INTO clothing_items(code, slot, name, reference_price, asset_status) VALUES
('le_noel_ao-1','top','Áo phao Noel đỏ tuyết',480000,'final'),
('le_noel_quan-1','bottom','Quần Noel trắng',240000,'final'),
('le_noel_giay-1','footwear','Bốt tuyết ánh băng',200000,'final'),
('le_noel_mu-1','hat','Mũ Noel đỏ tuyết',120000,'final'),
('le_noel_dam-1','dress','Đầm Băng Tuyết xanh băng',640000,'final'),
('le_noel_canh-1','backpack','Cánh Băng pha lê',600000,'final'),
('le_tet_ao-1','top','Ngũ thân Mai Vàng đỏ mai',480000,'final'),
('le_tet_quan-1','bottom','Quần lụa Tết ngà vàng',240000,'final'),
('le_tet_mu-1','hat','Khăn đóng Tết đỏ mai',120000,'final'),
('le_tet_dai-1','dress','Áo dài Hoa Đào hồng đào',640000,'final'),
('le_tet_canh-1','backpack','Cánh Hoa Đào hồng phấn',600000,'final');
INSERT INTO clothing_items(code, slot, name, reference_price, vip, sold_until, asset_status) VALUES
('vip_sao_ao-1','top','Bomber Ngân Hà tím sao',840000,true,NULL,'final'),
('vip_sao_quan-1','bottom','Quần Ngân Hà tím đêm',420000,true,NULL,'final'),
('vip_sao_giay-1','footwear','Giày Ngân Hà ánh sao',360000,true,NULL,'final'),
('vip_sao_canh-1','backpack','Cánh Ngân Hà tím sáng',630000,true,NULL,'final');
INSERT INTO fashion_collections(code, name, about, rarity, style, worn_by, sold_until, sort_order) VALUES
('ngan_ha','Ngân Hà','Bomber tím ánh sao với đôi cánh phát sáng, sao bay quanh người khi mặc.','legendary','luxury','all',NULL,19);
INSERT INTO fashion_collection_items(collection_code, item_code, sort_order) VALUES
('ngan_ha','vip_sao_ao-1',1),
('ngan_ha','vip_sao_quan-1',2),
('ngan_ha','vip_sao_giay-1',3),
('ngan_ha','vip_sao_canh-1',4);
