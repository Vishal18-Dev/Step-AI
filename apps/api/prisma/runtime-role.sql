-- Gives the role that the running API uses only what it needs. Run it as the owner of the tables after
-- every migration. It is safe to repeat:
--
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -v role=stepai_api -f prisma/runtime-role.sql
--
-- The role itself is made once, by hand, with a password: CREATE ROLE stepai_api LOGIN PASSWORD '...';
-- It must not own the tables, or it could switch off the triggers that protect history.

GRANT USAGE ON SCHEMA public TO :"role";
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM :"role";
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO :"role";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO :"role";

-- Only sign-in data and exercise drafts are ever deleted. A trigger protects approved exercises.
GRANT DELETE ON auth_sessions, auth_verifications, auth_two_factors, auth_rate_limits TO :"role";
GRANT DELETE ON exercises, exercise_versions TO :"role";

-- The log can be added to and read, never changed.
REVOKE UPDATE ON audit_logs FROM :"role";

-- The API has no business with the migration history.
REVOKE ALL ON _prisma_migrations FROM :"role";
