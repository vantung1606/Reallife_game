INSERT INTO household_items(code, name, description, reference_price, category, sort_order) VALUES
  ('armchair','Ghế bành','Ghế bành bọc vải, lưng cao. Có thể ngồi.',15000,'living',22),
  ('coffeetable','Bàn trà','Bàn gỗ thấp mặt bo tròn, có sách và ấm trà.',9000,'living',23),
  ('fireplace','Lò sưởi','Lò sưởi ốp gạch, lửa cháy tí tách. Ngồi cạnh thấy vui hơn.',52000,'living',24),
  ('aquarium','Bể cá','Bể kính có san hô và cá vàng.',38000,'decor',25),
  ('firtree','Cây thông','Cây thông trang trí dây đèn, quả châu và ngôi sao.',18000,'decor',26),
  ('piano','Đàn piano','Đàn đứng gỗ óc chó, phím trắng đen.',85000,'decor',27),
  ('vanity','Bàn trang điểm','Bàn có gương tròn và đèn. Có thể thay đồ.',21000,'bedroom',28),
  ('bathtub','Bồn tắm','Bồn sứ chân cong.',36000,'bathroom',29),
  ('washer','Máy giặt','Máy giặt cửa trước.',29000,'bathroom',30),
  ('gamedesk','Bàn chơi game','Hai màn hình, dàn máy có đèn màu.',62000,'study',31),
  ('bookcase','Tủ sách cao','Tủ kín tường, đầy sách.',24000,'study',32),
  ('treadmill','Máy chạy bộ','Để tập ở nhà.',44000,'study',33)
ON CONFLICT DO NOTHING;
