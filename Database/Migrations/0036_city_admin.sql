-- City Admin RBAC roles, city identity configs, and least-privilege grants for admin endpoints.
INSERT INTO roles(code, description) VALUES
  ('super_admin', 'Quản trị tối cao (toàn quyền hệ thống)'),
  ('city_admin', 'Quản trị thành phố (đô thị, quy hoạch, công trình, cư dân, dịch vụ, sự kiện)'),
  ('finance_admin', 'Quản trị tài chính (ngân sách, thuế, doanh nghiệp)'),
  ('infrastructure_admin', 'Quản trị hạ tầng (công trình, quy hoạch, giao thông, điện nước)'),
  ('environment_admin', 'Quản trị môi trường (nước, thoát nước, rác, mảng xanh, sự cố)'),
  ('viewer', 'Chỉ xem báo cáo và thống kê tổng quan')
ON CONFLICT (code) DO NOTHING;

INSERT INTO system_configs(key, value, description) VALUES
  ('city.name', '"Thành phố NOVA"', 'Tên hiển thị của thành phố trong trung tâm điều hành Admin'),
  ('city.code', '"NOVA-01"', 'Mã định danh thành phố')
ON CONFLICT (key) DO NOTHING;

-- Least-privilege grants for City Admin backend APIs (existing tables remain immutable where triggers enforce it).
GRANT INSERT ON admin_actions TO realm_app;
GRANT INSERT, DELETE ON user_roles TO realm_app;
GRANT UPDATE (status, updated_at) ON users TO realm_app;
GRANT UPDATE (name, about, max_floors, max_coverage_pct, value_pct, is_tradable) ON zoning_rules TO realm_app;
GRANT UPDATE (rate_bps, updated_at) ON taxes TO realm_app;
GRANT UPDATE (is_active, min_fine, max_fine, max_detention_minutes) ON laws TO realm_app;
GRANT UPDATE (value, description, updated_at) ON system_configs TO realm_app;
GRANT INSERT, UPDATE, DELETE ON city_events TO realm_app;
GRANT UPDATE (status, resolved_at) ON public_incidents TO realm_app;
GRANT UPDATE (status) ON businesses TO realm_app;

