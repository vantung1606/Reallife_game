-- Phase 3 economy rebalance: remove the 7x rau_muong cliff (210 -> 84 c/min) and lift L2-L29 crops out of the 30-36 c/min valley
-- while keeping the active-vs-passive curve rule tested by FarmTests.Higher_crops_take_longer_and_bring_less_for_each_hour_but_more_for_each_visit.
UPDATE farm_crops AS f SET price = v.price
FROM (VALUES
  ('rau_muong', 95),
  ('cai_xanh', 260),
  ('xa_lach', 320),
  ('ca_rot', 400),
  ('cu_cai', 540),
  ('khoai_tay', 760),
  ('ca_chua', 960),
  ('dua_leo', 960),
  ('dua_hau', 1900),
  ('dau_tay', 1950),
  ('chuoi', 2350),
  ('cam', 2800),
  ('xoai', 3700),
  ('thanh_long', 4300),
  ('nho', 5000),
  ('ca_phe', 7000),
  ('ca_cao', 9800),
  ('ho_tieu', 12600),
  ('sau_rieng', 34000),
  ('nhan_sam', 62000)
) AS v(code, price)
WHERE f.code = v.code;
