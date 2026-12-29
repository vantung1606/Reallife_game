-- Least-privilege grants allowing players to permanently delete and anonymize their own account (Google Play Account Deletion policy).
GRANT UPDATE (username, email, deleted_at) ON users TO realm_app;

