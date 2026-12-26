-- Newcomers get enough to open a first small shop: the licence, a lease, the shelf, and something to live on.
UPDATE system_configs SET value = '200000', description = 'Tiền khởi đầu của người mới, đủ mở một tiệm nhỏ, cấp một lần cho mỗi tài khoản' WHERE key = 'newcomer_grant_cents';

-- Those who came earlier get the difference, once for each account.
DO $$
DECLARE r record; v_id uuid; v_issuance uuid := (SELECT id FROM ledger_accounts WHERE code = 'ISSUANCE');
BEGIN
  FOR r IN
    SELECT t.actor_user_id AS user_id, w.ledger_account_id AS account, 200000 - e.amount AS missing
    FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id AND e.amount > 0 JOIN wallets w ON w.ledger_account_id = e.account_id
    WHERE t.kind = 'starting_grant' AND t.idempotency_scope = 'starting_grant' AND e.amount < 200000
  LOOP
    INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key, actor_user_id, description)
      VALUES ('starting_grant', 'starting_grant_more', r.user_id::text, r.user_id, 'Thêm vốn khởi nghiệp') ON CONFLICT (idempotency_scope, idempotency_key) DO NOTHING RETURNING id INTO v_id;
    CONTINUE WHEN v_id IS NULL;
    INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after)
      SELECT v_id, a.id, CASE WHEN a.id = v_issuance THEN -r.missing ELSE r.missing END, 0 FROM ledger_accounts a WHERE a.id IN (v_issuance, r.account) ORDER BY a.id;
  END LOOP;
END $$;
