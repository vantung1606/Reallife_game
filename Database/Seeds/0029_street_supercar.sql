-- The supercar of Racing World, for the streets of the city. The same price as there.
INSERT INTO vehicle_models(code, name, description, category, available, price, sort_order) VALUES
  ('apex0', 'Siêu Kẹo', 'Siêu xe từ khu đua, nay chạy ngoài phố. Rất thấp, bốc nhất và nhanh nhất thành phố.', 'car', true, 750000, 5)
ON CONFLICT (code) DO NOTHING;
UPDATE vehicle_models SET description = 'Xe bốn cửa, chạy êm, nhanh nhất trong các xe gia đình.' WHERE code = 'sedan' AND description = 'Xe bốn cửa, chạy êm và nhanh nhất trong bốn mẫu.';
