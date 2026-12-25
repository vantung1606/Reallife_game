INSERT INTO vehicle_models(code, name, description, price, sort_order) VALUES
  ('hatch', 'Sao Mai 1.0', 'Xe nhỏ năm cửa, dễ đỗ, hợp đường ngõ.', 45000, 1),
  ('sedan', 'Trường Giang 1.6', 'Xe bốn cửa, chạy êm và nhanh nhất trong bốn mẫu.', 62000, 2),
  ('van', 'Bến Thuyền Van', 'Xe cao và dài, khoang sau rộng, tăng tốc chậm.', 78000, 3),
  ('suv', 'Hòn Gai X', 'Gầm cao, đầm xe, tầm nhìn thoáng.', 86000, 4)
ON CONFLICT DO NOTHING;
