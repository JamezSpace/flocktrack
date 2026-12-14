# Database migrations

1. Add a UTF-8 SQL file here, for example `001_create_flocks.sql`. Use zero-padded numbers so filenames sort in execution order.
2. Set `DB_CONN_STRING` in the environment or in `api/.env`.
3. From `api`, run `pnpm migrate` with Node.js 24.2 or newer. In production, include this directory and the TypeScript scripts in the deployment.

The runner applies all pending files in one transaction. A SQL error rolls back the entire batch. Leave transaction control to the runner. Omit `BEGIN`, `COMMIT` and `ROLLBACK`, and run operations that require a separate transaction, such as `CREATE INDEX CONCURRENTLY`, outside this runner.

PostgreSQL records filenames and checksums in `schema_migrations`. Keep applied files unchanged and add a new file for each change. A second runner exits with an error if another migration is in progress.
