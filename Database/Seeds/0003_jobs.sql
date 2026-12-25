-- Jobs and the city's opening budget (every environment, idempotent).
INSERT INTO job_types(code, title, hourly_wage, tasks, task_seconds, energy_cost, skill_key) VALUES
('nurse_aide','Hộ lý',7200,6,6,20,'communication'), ('clerk','Nhân viên văn thư',6400,6,6,14,'communication'),
('mail_sorter','Nhân viên phân loại thư',6000,7,5,16,NULL), ('stocker','Nhân viên siêu thị',5600,7,5,18,NULL),
('tutor','Trợ giảng',6800,6,6,14,'communication'), ('office','Nhân viên văn phòng',7000,6,6,14,NULL),
('barista','Nhân viên quán cà phê',5400,7,5,16,'cooking'), ('packer','Công nhân đóng gói',6600,7,6,24,'stamina')
ON CONFLICT (code) DO NOTHING;
INSERT INTO system_configs(key, value, description) VALUES
('max_shifts_per_day', '12', 'Số ca làm tối đa một nhân vật được trả lương trong một ngày thật'), ('meal_price_cents', '1500', 'Giá một suất ăn')
ON CONFLICT (key) DO NOTHING;
-- Wages come from an account with real money in it.
WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, description)
           VALUES ('transfer', 'city_budget', 'opening-budget', 'Ngân sách thành phố ban đầu') ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id)
INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after)
SELECT t.id, a.id, CASE a.code WHEN 'ISSUANCE' THEN -500000000 ELSE 500000000 END, 0 FROM t, ledger_accounts a WHERE a.code IN ('ISSUANCE', 'CITY_TREASURY') ORDER BY a.id;
