-- The motorbikes have their shapes now and are for sale.
UPDATE vehicle_models SET available = true WHERE category = 'motorbike';
UPDATE vehicle_models SET description = 'Xe số tròn trịa, dễ lái trong phố nhỏ, có giá chở đồ.' WHERE code = 'moto_cub';
UPDATE vehicle_models SET description = 'Xe ga êm, có thùng sau, đi làm hằng ngày.' WHERE code = 'moto_scooter';
UPDATE vehicle_models SET description = 'Xe thể thao, bốc và nhanh nhất trong ba mẫu.' WHERE code = 'moto_sport';
