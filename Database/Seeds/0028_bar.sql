-- The bar on Đại lộ Nova: its drinks, none with alcohol, its job, and a free plot near the middle of the avenue.
INSERT INTO goods(code, name, about, kind, price, satiety, hydration, hygiene, mood, energy, raw, in_cafe, in_shop, in_bar, sort_order) VALUES
('hoang_hon_nova','Hoàng hôn Nova','Cam, dứa và siro lựu. Món tủ của quán, không cồn.','drink',1200,4,30,0,18,8,false,false,false,true,40),
('bien_xanh','Biển xanh','Soda chanh màu biển, không cồn.','drink',1000,0,32,0,15,6,false,false,false,true,41),
('mojito_dau','Mojito dâu','Dâu tươi, bạc hà, soda. Không cồn.','drink',1100,4,32,0,16,6,false,false,false,true,42),
('chanh_day_tuyet','Chanh dây tuyết','Chanh dây xay đá với mật ong.','drink',900,3,30,0,13,8,false,false,false,true,43),
('khoai_tay_chien','Khoai tây chiên','Đĩa nóng giòn để nhâm nhi.','food',950,30,0,0,9,6,false,false,false,true,44),
('dia_trai_cay','Đĩa trái cây','Đủ cho cả bàn.','food',1300,24,20,0,10,6,false,false,false,true,45)
ON CONFLICT (code) DO NOTHING;
UPDATE goods SET in_bar = true WHERE code IN ('nuoc_suoi','nuoc_cam') AND NOT in_bar;
INSERT INTO job_types(code, title, hourly_wage, tasks, task_seconds, energy_cost, skill_key, min_level, about) VALUES
('bartender','Nhân viên pha chế quán bar',5800,7,5,16,'cooking',1,'Pha đồ uống không cồn theo công thức, đúng thứ tự, và dọn bàn.') ON CONFLICT (code) DO NOTHING;
DO $$
DECLARE at record;
BEGIN
  IF EXISTS (SELECT 1 FROM locations WHERE kind = 'bar') THEN RETURN; END IF;
  -- Never a plot somebody owns, rents, builds on or votes about, and never somebody's home.
  SELECT p.id AS parcel, l.id AS location INTO at FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
    WHERE s.is_open AND l.kind = 'lot' AND l.place_name IS NULL AND (p.bounds[0])[0] - (p.bounds[1])[0] BETWEEN 35 AND 46 AND (p.bounds[0])[1] - (p.bounds[1])[1] BETWEEN 32 AND 46
      AND EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government')
      AND NOT EXISTS (SELECT 1 FROM developments d WHERE d.parcel_id = p.id AND d.replaced_at IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active')
      AND NOT EXISTS (SELECT 1 FROM city_proposals c WHERE c.parcel_id = p.id AND c.status = 'open') AND NOT EXISTS (SELECT 1 FROM npc_profiles n WHERE n.home_location_id = l.id)
    ORDER BY abs((center(p.bounds))[0] - 290) + 2 * abs((center(p.bounds))[1] - 130), p.parcel_code LIMIT 1;
  IF FOUND THEN
    UPDATE locations SET kind = 'bar', place_name = 'Quán bar Nova' WHERE id = at.location;
    UPDATE property_listings SET status = 'cancelled', closed_at = now() WHERE parcel_id = at.parcel AND status = 'active';
  END IF;
END $$;
