-- The ten kinds of zone, plus farmland. value_pct compares land prices with low-rise homes.
INSERT INTO zoning_rules(code, name, land_type, max_floors, max_coverage_pct, is_tradable) VALUES
  ('RM', 'Nhà ở mật độ trung bình', 'residential', 10, 55, true), ('O1', 'Văn phòng', 'commercial', 40, 60, true), ('S1', 'Dịch vụ', 'commercial', 8, 65, true),
  ('E1', 'Giải trí', 'commercial', 6, 70, true), ('G1', 'Công viên', 'public', 1, 10, false)
ON CONFLICT DO NOTHING;
UPDATE zoning_rules z SET name = v.name, about = v.about, value_pct = v.pct, sort_order = v.n FROM (VALUES
  ('R1', 'Nhà ở mật độ thấp', 'Nhà riêng và nhà phố tối đa 4 tầng. Yên tĩnh, ít xe.', 100, 1),
  ('RM', 'Nhà ở mật độ trung bình', 'Nhà phố và chung cư tối đa 10 tầng, có siêu thị nhỏ.', 140, 2),
  ('R2', 'Nhà ở mật độ cao', 'Chung cư tới 25 tầng. Đông dân nên cần hạ tầng mạnh.', 200, 3),
  ('C1', 'Thương mại', 'Cửa hàng, trung tâm thương mại và văn phòng. Nhiều việc làm.', 340, 4),
  ('O1', 'Văn phòng', 'Tòa nhà văn phòng tới 40 tầng.', 320, 5),
  ('I1', 'Công nghiệp', 'Nhà xưởng và kho bãi, cần đường rộng.', 120, 6),
  ('S1', 'Dịch vụ', 'Tiệm, siêu thị nhỏ và phòng khám phục vụ cư dân quanh đó.', 220, 7),
  ('E1', 'Giải trí', 'Quán xá và trung tâm vui chơi tối đa 6 tầng.', 240, 8),
  ('G1', 'Công viên', 'Đất công để làm bãi cỏ và lối dạo.', 60, 9),
  ('P1', 'Công cộng', 'Trường học, bệnh viện và cơ quan nhà nước.', 120, 10),
  ('A1', 'Nông nghiệp', 'Ruộng vườn, chỉ được xây nhà nhỏ.', 40, 11)
) v(code, name, about, pct, n) WHERE v.code = z.code;
UPDATE land_parcels p SET zoning_code = 'G1' FROM locations l WHERE l.id = p.location_id AND l.kind = 'park' AND p.zoning_code = 'P1';
