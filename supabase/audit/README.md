# BEESOFT — InsForge Read-Only Metadata Export (Phase 1.5)

Generated: 2026-12-25
Source project: `beeejoy` (app key `js5krty8`, region `ap-southeast`)
Purpose: capture the *actual* live schema so the InsForge → Supabase migration does not depend on `migrations/`, which is provably incomplete.

## Safety attestation

- **Read-only.** Every database statement executed was a `SELECT`. No `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`, `CREATE`, `TRUNCATE`, `GRANT`, `REVOKE` or `CALL` was issued.
- `db query --unrestricted` was attempted and **rejected by the platform** ("Unrestricted SQL execution is disabled on this project"). All exports below succeeded in the default restricted mode.
- **Supabase: not touched.** No connection, query, or configuration call was made to any Supabase project.
- **Application code / env vars: not modified.** The only filesystem writes are the artifacts in this folder.
- **Nothing committed or pushed.** `git status` was only read.
- **No secrets exported.** Deliberately excluded from every query:
  - `auth.users` row values — including `email`, `password`, `profile`, `metadata` (schema and *aggregate counts* only)
  - `storage.objects.s3_access_key_id` and `storage.objects.uploaded_by` (credential id / user id)
  - the entire `storage.s3_access_keys` table (`access_key_id`, `secret_access_key_encrypted`) — **never queried**
  - the entire `system.secrets` schema/table — **never queried**
  - `auth.config`, `auth.oauth_configs`, `auth.custom_oauth_configs` row data (SMTP/OAuth credentials) — **never queried**; only trigger names observed
  - `.insforge/project.json`, `.env*` contents — **never read**
- Secret scan over all 33 data artifacts plus this README (bcrypt `$2[aby]$`, JWT `eyJ….`, `-----BEGIN`, `postgres(ql)://user:pass@`, `AKIA…`, `ghp_…`, `sk_live_…`, `secret|password|token|api_key = <16+ chars>`, email-like strings):
  - **Credential-pattern hits: 0** (the only `-----BEGIN` match is this file naming the pattern itself)
  - **Redaction applied:** the `User:` line in `00-cli-current.txt` (the project owner's CLI account name and email) has been masked. It is account identity, not migration data, and `insforge login` already records it elsewhere. Post-redaction re-scan: **0 email-like strings**.
  - Retained as provenance (not secrets): project id `24d8903d-…`, app key `js5krty8`, public host `https://js5krty8.ap-southeast.insforge.app`.

## How to reproduce

```powershell
cd d:\beeejoy.com          # the CLI only resolves .insforge/project.json from the repo root
npx @insforge/cli --json db query "<SELECT ...>" | Out-File -Encoding utf8 supabase\audit\<file>
```

## File index

| File | Contents | Covers |
|---|---|---|
| `00-cli-current.txt` | CLI context (project id, region, host) | provenance |
| `00-metadata.json` | Platform metadata: DB size, **exact per-table row counts**, storage size, bucket object counts, auth config (providers, email verification, password policy) | G-9, G-10 |
| `01-migrations-applied.json` | **Applied migration history including full SQL statements** (5 migrations, 230 statements) | G-3 |
| `02-tables.json` | `pg_tables` for `public` (20 tables) | inventory |
| `03-columns.json` | `information_schema.columns` for all `public` tables — **231 columns** — type, nullability, default, generated expression | G-1, inventory |
| `04-constraints.json` | `pg_get_constraintdef` for all `public` tables — **103 constraints: 28 FK, 20 PK, 42 CHECK, 13 UNIQUE** | G-1, G-11 |
| `05-indexes.json` | `pg_indexes` — **80 rows = 43 explicit `CREATE INDEX` + 37 constraint-backed** (20 `_pkey`, 13 unique, 4 misc) across 20 tables | inventory |
| `06-sequences.json` | `pg_sequences` with `last_value` | G-9 |
| `07-views.json` | `information_schema.views` definitions | inventory |
| `08-functions.json` | **all 187** functions in `public` (incl. extension-owned) | G-2 |
| `08-functions-app.json` | **the 21 application functions only** (extension-owned filtered via `pg_depend … deptype='e'`) | G-2 |
| `09-extensions.json` | `pg_extension`: name, install schema, version | G-12 |
| `10-triggers.json` | `pg_get_triggerdef` for all 43 non-internal triggers across all schemas — **12 are application triggers** (7 `public` + 5 `auth`), the other 31 are platform/extension-owned | G-5 |
| `11-policies.json` | `db policies` — **all 46 RLS policies** (table, name, cmd, roles, USING, WITH CHECK) | G-4 |
| `12-grants-tables.json` | `information_schema.role_table_grants` for `public` — **295 grant rows** | G-6 |
| `13-grants-functions.json` | `information_schema.routine_privileges` for `public` — **375 grant rows** | G-6 |
| `14-roles.json` | `pg_roles` attributes (no password column exists in `pg_roles`) | role model |
| `15-auth-schema.json` | `auth` schema column metadata only | G-7 |
| `16-auth-user-aggregates.json` | `auth.users` **aggregate counts only** — no row values, no hashes | G-7 |
| `17-auth-provider-distribution.json` | count by `profile->>'provider'` (all `(none)`) | G-7 |
| `18-profile-role-distribution.json` | count by `public.profiles.role` | G-7 |
| `19-auth-jsonb-key-names.json` | **key names only** present in `auth.users.profile`/`metadata` — no values | G-7 |
| `20-storage-schema.json` | `storage` schema column metadata — **29 columns**; reveals `s3_access_keys`, which was never read | G-8 |
| `21-storage-buckets.json` | bucket list + public flag | G-8 |
| `22-row-counts.json` | `pg_stat_user_tables` `n_live_tup` cross-check | G-9 |
| `23-storage-objects-manifest.json` | 82 objects: `bucket, key, size, mime_type, uploaded_at` — **no credentials, no user ids, no URLs** | G-8 |
| `24-missing-tables-ddl.sql` | **`db export` DDL for the 3 drifted tables** (`site_settings`, `membership_payments`, `seller_withdrawals`) | G-1 |
| `25-full-schema-export.sql` | full `db export --no-data` (20 tables, 46 policies, 10 triggers, 43 indexes, 2 sequences) | baseline |
| `26-app-functions.sql` | runnable `CREATE OR REPLACE FUNCTION` for the 21 app functions | G-2 |
| `27-policies.sql` | runnable `CREATE POLICY` for all 46 policies | G-4 |
| `28-grants-nonowner.sql` | runnable `GRANT` for every `anon`/`authenticated` table privilege | G-6 |
| `29-views.sql` | runnable `CREATE OR REPLACE VIEW` for the 2 views | inventory |
| `30-app-triggers.sql` | runnable `CREATE TRIGGER` for the 7 `public` + 5 `auth` triggers | G-5 |
| `PHASE-2-COMPATIBILITY-REPORT.md` | Phase 2 compatibility review: drift, 12 incompatibilities, code changes, open decisions | Phase 2 |
| `PHASE-2.5-MIGRATION-BLUEPRINT.md` | Phase 2.5 blueprint: table/function/trigger/RLS/auth/storage mapping, generated-column fixes, admin-UUID preservation, ordered sequence | Phase 2.5 |
| `PHASE-3-PREPARATION-REPORT.md` | Phase 3 report on the SQL package in `../migrations/`: method, measured object inventory, static checks, 4 newly found export defects, security decisions, boundary attestation | Phase 3 |
| `PHASE-3.1-INDEPENDENT-REVIEW.md` | Phase 3.1 independent static audit of the files on disk: PASS/FAIL/RUNTIME verdicts for all 15 checks, dependency graph, 3 blocking defects (incl. the enum-type artifact in `0003`), corrections to earlier phases | Phase 3.1 |
| `PHASE-3.2-REPAIR-REPORT.md` | Phase 3.2 repair record: F-1…F-6 closed, per-file diffs, byte-level preservation proofs, post-repair verification census, and the relocation of `9001`–`9004` to `../deferred/` | Phase 3.2 |
| `PHASE-3.3-FINAL-AUDIT.md` | Phase 3.3 final independent audit, re-measured from disk: items 1–13 **PASS**, item 14 **FAIL** (documentation only: D-1/D-2/D-3 + advisory A-3), static applicability to an empty Supabase project = **REQUIRES RUNTIME VERIFICATION**, recommendation **READY FOR CONTROLLED SUPABASE TEST**, plus a self-disclosure of 7 probe errors found and corrected | Phase 3.3 |
| `PHASE-3.3.1-DOCUMENTATION-FIX-REPORT.md` | Phase 3.3.1 corrections: the two inaccurate `auth` claims in the `README` files, new register entry **U-1b** (10 `auth.users` foreign keys in `0004`, 35 `auth.uid()` call sites), and the A-3 decision. **No SQL file changed** | Phase 3.3.1 |
| `PHASE-3.4-PRE-EXECUTION-REPORT.md` | Phase 3.4 pre-execution fixes: `extensions.` qualification of the 5 pgcrypto calls in `verify_manual_payment()` (the only SQL change, +55 B, hash-reconstruction proof), live `pg_enum` read closing **U-2**, and a traced answer to the sequence-privilege question **U-5** (writer = `service_role`; the commented `anon`/`authenticated` grants stay commented) | Phase 3.4 |
| `PHASE-3.4.1-VIEW-WRITE-ACCESS-FIX-REPORT.md` | Phase 3.4.1, from an independent review finding: `0009` §9.1 gave `anon`/`authenticated` `INSERT`/`UPDATE`/`DELETE` on the two `public_*` views, and a plain view writes its base tables **as the owner** — with 0 `FORCE ROW LEVEL SECURITY`, `0008`'s `vendors` policies would not have bound an anonymous write. Adds the `REVOKE` as §9.1b (normalisation **N14**, item **U-15**), a simulated privilege-arithmetic check (141 issued → 129 effective, 4 `SELECT` kept, 0 app write call sites affected), the runtime probe that still has to pass, and the counts superseded in earlier reports. **No migration applied** | Phase 3.4.1 |
| `PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md` | Phase 3.4.2, a second independent permission audit: every client factory classified (`anon` / user JWT / `service_role`, 93 files, 202 table call sites + 6 RPC sites), which exposed that `0009` granted **`service_role` nothing** although 43 files authenticate as it — `BYPASSRLS` is not an object privilege, so the whole admin/seller/ingest/download surface would have failed `42501`. Adds the minimal derived set (`0009` **§9.6** 36 privileges / 17 tables, **§9.7** 2 sequence `USAGE`, **§9.8** 1 `EXECUTE` — the last forced by §9.4's own `PUBLIC` revoke; normalisation **N16**, item **U-17**), and fixes the verified default-ACL leak by removing `MAINTAIN`/`REFERENCES`/`TRIGGER`/`TRUNCATE` from `anon`/`authenticated` for future tables (**head of `0001`, before `0003`**) and for the 20 existing tables (**§9.9**, 160 bits; **N15**, **U-16**). `0009` is now **27 303 B / 402 lines / 211 statements** (`GRANT` 195, `REVOKE` 13) at SHA `56DBA5F6…`; the 129-bit anon/authenticated DML set is re-verified unchanged. **No migration applied, no database contacted** | Phase 3.4.2 |
| `PHASE-3.4.3-PACKAGE-VERIFICATION-REPORT.md` | Phase 3.4.3, the closing re-verification of the seven-point brief, re-measured from disk with a comment- and dollar-quote-aware SQL splitter: per-file integrity (bytes / CRLF / bare-LF / BOM / SHA-256) for all 9 base + 4 deferred files, **489** base executable statements (`0001` 5 · `0002` 2 · `0003` 25 · `0004` 151 · `0005` 18 · `0006` 3 · `0007` 8 · `0008` 66 · `0009` 211) and 0 unterminated statements, Phase 3.4 / 3.4.1 marker presence, both halves of the default-ACL fix re-proved (160 bits, §9.9 object set == `0003` table set), the 39-statement `service_role` minimum with a per-exclusion re-open table, a **static** pgcrypto verdict (source has it in `public` 1.3; target placement is still **R5**) with probe + three mutually exclusive remedy branches, the deferred lane confirmed outside `migrations/`, the final apply order, and a read-only comparison of `supabase.zip` (59/60 entries identical). Finds and fixes 3 documentation defects (`README` **N1** “six statements” → five; register **U-2** still marked BLOCKER after Phase 3.4 closed it; a drifted `0001` line pointer in the Phase 3.4 report). **No SQL changed; no migration applied; no database contacted; no ZIP created; no git command wrote anything** (only a one-line `.gitignore` entry, plus the §12 addendum that removes the locked `.audit-scratch\out.txt` secret residue and proves no credential value ever reached the package) | Phase 3.4.3 |

> **Location change (Phase 3.2):** the deferred files `9001`–`9004` referenced throughout this folder
> are **no longer in `supabase/migrations/`** — they now live in [`../deferred/`](../deferred/). The
> paths in `PHASE-3-PREPARATION-REPORT.md` and `PHASE-3.1-INDEPENDENT-REVIEW.md` are left as written
> because they are dated records of the state at the time; see `PHASE-3.2-REPAIR-REPORT.md`.

## Known gaps in `db export` (why the catalog dumps above are required)

Verified against `25-full-schema-export.sql`:

| Object kind | In `db export`? | Authoritative artifact |
|---|---|---|
| `CREATE TABLE` | ✅ 20 | 25 / 03 |
| `CREATE POLICY` | ✅ 46 | 25 / 11 |
| `CREATE TRIGGER` | ⚠️ only 10 of 43, and no `DROP TRIGGER` | **10 / 30** |
| `CREATE INDEX` | ✅ 43 | 25 / 05 |
| **`CHECK` / `UNIQUE` / `FK` constraints** | ❌ **omitted entirely** | **04** |
| **`CREATE TYPE` (the 2 download enums)** | ❌ **omitted entirely** | `migrations/20261209173000` |
| **`GRANT` / `REVOKE`** | ❌ **omitted entirely** | **12 / 13 / 28** |
| `CREATE FUNCTION` | ✅ **present — 21** (`CREATE OR REPLACE FUNCTION`) | 25 / 08-app / 26 |
| `CREATE VIEW` | ✅ **present — 2** | 25 / 07 / 29 |
| **`GENERATED ALWAYS AS`** | ❌ **omitted** — `click_date`/`view_date` flatten to plain `date` | **03-columns.json** |
| **Sequence values** | ❌ no `SETVAL`/`ALTER SEQUENCE` | **06** |
| `COMMENT ON` | ❌ omitted | `01-migrations-applied.json` |

**Conclusion: `db export` alone is not a valid migration artifact.** Replaying `25-full-schema-export.sql` would create tables with no CHECK constraints, no enums, no grants, no sequence values, no `auth.users` trigger, and would silently convert the two `GENERATED ALWAYS AS analytics_dhaka_day(occurred_at)` columns into plain writable `date` columns.

> **Correction (Phase 2):** two rows in the original version of this table were wrong. `db export` *does* emit the 21 functions and the 2 views; the Phase 1.5 census matched the literal string `CREATE FUNCTION` and so missed `CREATE OR REPLACE FUNCTION`. See `PHASE-2-COMPATIBILITY-REPORT.md` §11.

## Export blocked by design (needs a decision, not more access)

**G-7 is partial.** The approval forbids exporting user row values, and the OAuth provider per user cannot be recovered from schema or aggregates alone:

- `auth.identities`, `auth.sessions`, `auth.refresh_tokens` **do not exist** on InsForge (`15-auth-schema.json`).
- `profile->>'provider'` is `(none)` for all 11 users (`17-auth-provider-distribution.json`).
- The only jsonb key names in `auth.users.profile`/`metadata` are `name` and `avatar_url` (`19-auth-jsonb-key-names.json`) — key *names* only, no values exported.

Consequence: the **5 users with a NULL password** cannot be classified as GitHub-vs-Google from this export. Resolving it requires either reading `auth.users` row values (excluded by this approval) or an alternative source (InsForge dashboard, server logs, or per-user re-link at first login). No write operation would have helped — this is a data-model gap, not a permissions gap.

## Headline findings confirmed by this export

1. **Only 5 migrations are applied**, matching the 5 local files — so `site_settings`, `membership_payments` and `seller_withdrawals` were created **ad hoc, outside version control**. Their real DDL is now in `24` + `03` + `04`.
2. **`service_role` does not exist** on this project, and receives **zero grants** (`14-roles.json`, `12-grants-tables.json`). Every `DO $do$ … rolname = 'service_role'` block in the migration history never executed.
3. **`project_admin` holds BYPASSRLS** and owns the schema; that, not RLS, is what protects server-key writes today.
4. **`site_settings` grants full `INSERT/UPDATE/DELETE/SELECT` to `anon` and `authenticated`** at table level — protected only by RLS. Should be tightened during the port.
5. **`auth.users` on InsForge has no `identities`, `sessions` or `refresh_tokens` tables**, and its jsonb columns contain only `name` and `avatar_url`. There is **no stored record of which OAuth provider any user signed in with** → the 5 password-less users' provider is unrecoverable from the database.
