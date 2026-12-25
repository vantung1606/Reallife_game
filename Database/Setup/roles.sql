-- Same roles and databases as Docker/Config/postgres/01-roles.sh, for a PostgreSQL that runs directly on the machine.
CREATE ROLE realm_owner LOGIN PASSWORD :'owner_pw';
CREATE ROLE realm_app LOGIN PASSWORD :'app_pw';
CREATE DATABASE realm OWNER realm_owner;
REVOKE CONNECT ON DATABASE realm FROM PUBLIC;
GRANT CONNECT ON DATABASE realm TO realm_app;
-- The test databases realm_test_1 and realm_test_2 are created by "dev.ps1 test".
