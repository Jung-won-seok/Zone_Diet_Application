-- Run on the new test database after installing schema.sql. Set a unique
-- password and enable LOGIN for this role when connecting the test deployment.
CREATE ROLE zone_diet_app NOLOGIN;
GRANT USAGE ON SCHEMA leben TO zone_diet_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA leben TO zone_diet_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA leben TO zone_diet_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA leben TO zone_diet_app;
REVOKE UPDATE, DELETE ON leben.membership_ledger FROM zone_diet_app;

DO $$
DECLARE
  app_table text;
BEGIN
  FOR app_table IN SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'leben' LOOP
    EXECUTE format('CREATE POLICY zone_diet_server ON leben.%I TO zone_diet_app USING (true) WITH CHECK (true)', app_table);
  END LOOP;
END;
$$;
