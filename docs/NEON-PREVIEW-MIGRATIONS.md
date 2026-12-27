# Builder88 Neon preview migrations

## Status: BLOCKED

The isolated preview already contains Builder88 data, but there is no Neon-specific migration ledger or verified Neon baseline, and original-data parity has not been proven. Therefore, migration execution is blocked. The status is recorded in `drizzle/neon-preview/manifest.json`; it is not an applied-migration ledger.

The Drizzle journal intentionally remains limited to its original legacy entries `0000`–`0003`. The Neon migration candidates `0004`–`0006` are not registered as applied or ready to replay. There is no preview migration runner or package script. `npm run check:migrations` is static-only; it reads local files and does not connect to a database.

Do not run Drizzle migrations, individual SQL files, or a manual database change on preview until a Neon-specific baseline and ledger are established and original-data parity has been proven. Production remains out of scope. Migration `0001` was made data-preserving by removing its integration-row deletion; that code change does not establish that replay is safe.

## Code safeguards prepared but unapplied

The unregistered `0006` candidate hardens invite membership against unverified email claims, prevents `owner_id` changes through project updates, and limits integration visibility and mutation to the project owner or connector. Because it is unapplied, these changes are not effective in the preview database yet.

Object storage requires explicit `NEON_OBJECT_STORAGE_BUCKET`, `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` settings. `AWS_REGION` defaults to `us-east-2`. The bucket has no code fallback; missing or invalid configuration fails closed. Project file cleanup removes storage objects before metadata, and a failed object deletion stops metadata deletion so the application can retry safely.

## Rollback and release checks

Rollback is application-only: redeploy the prior application version and leave additive database schema in place. No database rollback, branch reset, restore, or destructive SQL test was performed. The code-only tests exercise gate behavior and cleanup ordering without database calls.

Before any future migration execution, the release gate must prove all of the following for the isolated preview: a Neon-specific migration ledger exists, the current schema has a verified baseline, and original-data parity is proven. Then review the migration SQL and authorization behavior, including database-owner bypass and the actual runtime role. Do not treat a successful static check as proof of live RLS, storage, restore, or OAuth behavior.
