-- Separate vehicle categories (bicycle, motorbike, car) so players can buy and own one of each.
ALTER TABLE vehicle_models
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'car' CHECK (category IN ('bicycle', 'motorbike', 'car')),
  ADD COLUMN IF NOT EXISTS available boolean NOT NULL DEFAULT true;

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'car' CHECK (category IN ('bicycle', 'motorbike', 'car'));

-- Replace single-vehicle unique index with one active vehicle per category per character.
DROP INDEX IF EXISTS ux_vehicles_owner;
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicles_owner_category
  ON vehicles(character_id, category) WHERE sold_at IS NULL;

-- Make sure existing app role can insert category when buying a bicycle or car.
GRANT INSERT (character_id, model_code, category, color, x, z, yaw) ON vehicles TO realm_app;

-- Purchasable 3D Urban Sport Bicycles (rendered & rideable in-game).
INSERT INTO vehicle_models(code, name, description, category, available, price, sort_order) VALUES
  ('bike_urban', 'Nova Urban 7S', 'Xe đạp thể thao đô thị khung nhôm, phanh đĩa đôi, bộ đề 7 tốc độ.', 'bicycle', true, 2500, 10),
  ('bike_sport', 'Hồng Hà Sport', 'Xe đạp đường phố nhẹ nhanh, chắn bùn sau, chuông đồng và đèn LED.', 'bicycle', true, 3200, 11)
ON CONFLICT (code) DO UPDATE SET
  category = EXCLUDED.category,
  available = EXCLUDED.available;

-- Motorbikes catalog (coming soon — no 3D render yet).
INSERT INTO vehicle_models(code, name, description, category, available, price, sort_order) VALUES
  ('moto_cub', 'Nova Wave 110', 'Xe số tiết kiệm xăng, linh hoạt phố nhỏ.', 'motorbike', false, 14500, 20),
  ('moto_scooter', 'Hòa Bình Vision', 'Xe ga cốp rộng, êm ái đi làm hằng ngày.', 'motorbike', false, 22000, 21),
  ('moto_sport', 'Bạch Đằng 150', 'Xe côn tay thể thao, tăng tốc mạnh mẽ.', 'motorbike', false, 31000, 22)
ON CONFLICT (code) DO UPDATE SET
  category = EXCLUDED.category,
  available = EXCLUDED.available;

