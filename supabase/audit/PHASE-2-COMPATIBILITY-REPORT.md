# Phase 2 — Supabase Migration Compatibility Report

Generated: 2026-12-25
Inputs: `supabase/audit/` (33 artifacts + `README.md`) and repository files only.
Boundaries honoured: no InsForge connection, no Supabase connection, no application/migration/env modification, no object creation, no commit/push. All working-tree changes preserved (`git status` unchanged by this phase).

---

## 1. Manifest verification (Task 1)

`supabase/audit/` contains **34 files**: 33 data artifacts + `README.md`. Every artifact named in the README index exists, and no file is missing from the index. Internal counts were re-derived from the JSON envelopes, not from the README text.

| Artifact | Verified content |
|---|---|
| `00-metadata.json` | exact per-table row counts, 2 buckets, auth config, DB 0.0142 GB, storage 0.0384 GB |
| `01-migrations-applied.json` | 5 migrations / **230 statements** (144+25+44+2+15) |
| `02-tables.json` | 20 | `03-columns.json` | 231 columns |
| `04-constraints.json` | 103 = 28 FK + 20 PK + 42 CHECK + 13 UNIQUE |
| `05-indexes.json` | 80 rows = 43 explicit + 37 constraint-backed |
| `06-sequences.json` | 2 (`analytics_download_clicks_id_seq`=12, `analytics_page_views_id_seq`=717) |
| `07-views.json` / `08-functions-app.json` | 2 views / 21 app functions (187 total incl. extension-owned) |
| `09-extensions.json` | 6 | `10-triggers.json` | 43 (12 in `public`+`auth`) |
| `11-policies.json` | 46 | `12/13-grants-*.json` | 295 + 375 rows |
| `14-roles.json` | 16 roles | `15..19` | auth schema + aggregates only |
| `20..23` | storage schema, 2 buckets, row counts, 82-object manifest |
| `24..30` | derived SQL (drifted tables, full export, functions, policies, grants, views, triggers) |

**No artifact was found to be empty, truncated, or inconsistent with its own recorded counts.**

---

## 2. Schema export vs applied migration history (Task 2)

The 5 applied migration versions match the 5 local files in `migrations/` **exactly** (including `20261216120000_add-download-click-analytics`, which is untracked in git). So the applied history and the local migration directory agree — and both disagree with the live database.

### 2.1 Object-level drift (live − migrations)

| Kind | In migrations | Live | Drift |
|---|---|---|---|
| Tables | 17 | 20 | `site_settings`, `membership_payments`, `seller_withdrawals` |
| Functions | 17 unique (18 `CREATE FUNCTION` lines — `analytics_report` is defined twice) | 21 | `approve_membership_payment`, `reject_membership_payment`, `request_seller_withdrawal`, `admin_update_seller_withdrawal` |
| Policies | 40 | 46 | 6 — the 2 per drifted table |
| Reverse direction | — | — | **0**: every object in the migration history still exists live |

### 2.2 Body-level drift (object exists in both, but is *different*)

Name-level diffing is insufficient. Comparing the `analytics_report` precedent showed that migration text and live definitions must be compared statement-by-statement. Re-running that comparison across all 21 functions found exactly two:

| Function | Migration body | Live body | Evidence |
|---|---|---|---|
| `public.is_admin()` | `WHERE id = auth.uid() AND role = 'admin'` — *any* admin profile qualifies | `WHERE id = auth.uid() AND id = 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'::uuid AND role = 'admin'` — **exactly one user can ever be admin**; also re-typed from `plpgsql` to `sql` | `08-functions-app.json`; UUID absent from all of `migrations/*.sql` |
| `public.enforce_profile_update_guard()` | 8 lines: if not admin, freeze `role`/`id`/`email` | 4-tier rewrite: identity immutability, sole-admin account protection, `auth.uid() IS NULL` ⇒ allow role elevation, block creation of *additional* admins, block self role-change | `08-functions-app.json` vs `migrations/20261016091958_initial-schema.sql:90` |

**Consequence:** replaying `migrations/` into Supabase produces a **materially weaker** admin model than production. `migrations/` is not the source of truth; `25-full-schema-export.sql` / `26-app-functions.sql` / `08-functions-app.json` are.

### 2.3 `db export` fidelity — corrected census of `25-full-schema-export.sql`

| Object kind | Present in `25`? | Authoritative source |
|---|---|---|
| `CREATE TABLE` ×20 | ✅ | 25 |
| `CREATE OR REPLACE FUNCTION` ×21 | ✅ **present** | 25 / 26 |
| `CREATE OR REPLACE VIEW` ×2 | ✅ **present** | 25 / 29 |
| `CREATE POLICY` ×46, `ENABLE RLS` ×20 | ✅ | 25 / 27 |
| `CREATE INDEX` ×43, `CREATE SEQUENCE` ×2 | ✅ | 25 / 05 |
| **`GENERATED ALWAYS AS`** | ❌ **0** — flattened to plain `date` | **`03-columns.json`** |
| **Table-level `CHECK`** | ❌ **0** (all 9 `CHECK (` hits are policy `WITH CHECK`) | **`04-constraints.json`** (42) |
| **`CREATE TYPE`** | ❌ 0 | `migrations/20261209173000_download-sources.sql` |
| **`GRANT` / `REVOKE`** | ❌ 0 / 0 | `12` / `13` / `28` |
| **`COMMENT ON`** | ❌ 0 | `01-migrations-applied.json` |
| **Sequence `last_value`** | ❌ no `SETVAL` | `06-sequences.json` |
| **Trigger `on_auth_user_created`** | ❌ **0 hits** | `10-triggers.json` / `30-app-triggers.sql` |

Replaying `25` unmodified would silently produce: tables with no CHECK constraints, no enums (so `product_download_sources` cannot even be created), non-generated `click_date`/`view_date`, no grants, and no auth trigger.

---

## 3. VERIFIED COMPATIBLE

| # | Finding | Evidence |
|---|---|---|
| C-1 | **The query layer is the same library.** `@insforge/sdk` depends on `@supabase/postgrest-js@^1.21.3`, so `.from().select().eq().order().maybeSingle()`, nested resource embedding (`orders(...manual_payment_submissions(...))`) and `.rpc()` translate 1:1. | `apps/web/package-lock.json` (sdk dependencies block) |
| C-2 | **All 46 RLS policy expressions are portable.** They use only `auth.uid()` (24), `is_admin()` (33), plain column comparisons and `IN (SELECT …)` subqueries. Zero references to `project_admin`, `session_user`, `current_user`, or any InsForge-only helper. | `11-policies.json` |
| C-3 | **All 20 tables have RLS enabled**, and none uses `FORCE ROW LEVEL SECURITY` — same model as Supabase. | `25-full-schema-export.sql` (20 / 0) |
| C-4 | **19 of 21 function bodies are portable standard SQL/plpgsql.** No `http`/`net.`/`wp_get`/`dblink` usage (0 lines in `26-app-functions.sql`); `pg_notify` is used only by `log_storage_egress` and Supabase supports it; all 21 pin `search_path`. | `26-app-functions.sql` |
| C-5 | **`analytics_dhaka_day()` is `IMMUTABLE PARALLEL SAFE STRICT`** with `SET search_path TO 'pg_catalog','pg_temp'`, computing the UTC+6 day by epoch arithmetic (`DATE '1970-01-01' + FLOOR((EXTRACT(EPOCH FROM p_instant) + 21600) / 86400)`) rather than `AT TIME ZONE`. This is exactly why it can back a generated column, and it remains valid on Supabase. | `08-functions-app.json` |
| C-6 | **Both views are plain projections** with `WHERE` filters (`public_software_releases`, `public_vendors`) and reference only `public` tables. | `29-views.sql` |
| C-7 | **Constraints port cleanly**: 28 FK, 20 PK, 42 CHECK, 13 UNIQUE, including partial unique indexes `uq_membership_payments_active_vendor_plan` (partial on `status = ANY(ARRAY['pending','paid_pending_review'])`) and `uq_membership_payments_gateway_txn … WHERE gateway_txn_id IS NOT NULL`. | `04-constraints.json`, `24-missing-tables-ddl.sql` |
| C-8 | **Required extensions are all available on Supabase.** Live: `pgcrypto 1.3` (needed by `verify_manual_payment` and every `gen_random_uuid()` default), `vector 0.7.4`, `plpgsql`. `http 1.7` is installed in `public` but referenced by **no app function**, so its absence on Supabase is harmless. `pg_cron` and `pg_stat_statements` are platform-managed there. | `09-extensions.json`, `26-app-functions.sql` |
| C-9 | **Storage client API matches supabase-js shape**: `.storage.from(bucket).upload/remove/getPublicUrl/createSignedUrl(path, ttl)` and the `data.signedUrl` property. | `apps/web/app/api/admin/download/[productId]/route.ts:81-86`, `apps/web/app/api/admin/branding/route.ts:134-148` |
| C-10 | **Role model is a superset-compatible fit**: `anon` and `authenticated` already exist as `NOLOGIN` roles, same as Supabase. | `14-roles.json` |
| C-11 | **Auth semantics align with Supabase's OTP model**: `verifyEmailMethod=code`, `resetPasswordMethod=code`, `passwordMinLength=6`, `requireEmailVerification=true`, `disableSignup=false`. | `00-metadata.json` (auth block) |
| C-12 | **Two `BIGSERIAL` sequences** are ordinary Postgres sequences; Supabase needs no special handling beyond `setval` after data load. | `03-columns.json`, `06-sequences.json` |
| C-13 | **Small data volume.** 660 rows across the 12 populated tables; 8 tables are empty (`licenses`, `license_activations`, `orders`, `order_items`, `manual_payment_submissions`, `product_download_sources`, `seller_withdrawals`, `storage_quota_alerts`). Largest single table is `analytics_page_views` at 378 rows. | `00-metadata.json` |

---

## 4. VERIFIED INCOMPATIBLE

| # | Finding | Evidence | Required change |
|---|---|---|---|
| I-1 | **`handle_new_user()` reads InsForge-only columns.** Body: `COALESCE(NEW.profile->>'name', NEW.metadata->>'name', '')`. Supabase's `auth.users` has no `profile`/`metadata` columns (it has `raw_user_meta_data`). | `08-functions-app.json`; column list in `15-auth-schema.json` | Rewrite to `NEW.raw_user_meta_data->>'full_name'` / `->>'name'` |
| I-2 | **`auth.users` is a different table, not a superset.** Live columns: `id, email, password, email_verified, created_at, updated_at, profile jsonb, metadata jsonb, is_project_admin, is_anonymous`. Supabase/GoTrue expects `encrypted_password`, `email_confirmed_at`, `raw_user_meta_data`, `aud`, `role`, `instance_id` … none of which exist here. | `15-auth-schema.json` (10 columns) | User rows **cannot be copied by `INSERT … SELECT`**; requires GoTrue-shaped construction (see U-1) |
| I-3 | **No OAuth identity linkage exists at all.** `auth.identities`, `auth.sessions`, `auth.refresh_tokens` are absent, so there is nothing to migrate into Supabase's `auth.identities`. | `15-auth-schema.json`, `17-auth-provider-distribution.json`, `19-auth-jsonb-key-names.json` | See U-1 |
| I-4 | **`30-app-triggers.sql` is not replayable.** Lines 1–4 create triggers on `auth.config`, `auth.custom_oauth_configs`, `auth.email_otps`, `auth.oauth_configs` executing `system.update_updated_at()`. None of these tables or the `system` schema exist on Supabase. Only **8 of the 12** triggers are portable: `on_auth_user_created` + `trg_order_item_guard`, `trg_recalculate_order_total`, `trg_validate_order_item`, `trg_order_update_guard`, `trg_enforce_single_primary_download`, `trg_profile_update_guard`, `trg_vendor_update_guard`. | `30-app-triggers.sql`, `10-triggers.json` | Trim to the 8 portable triggers |
| I-5 | **Generated columns are lost by the export.** `analytics_download_clicks.click_date` and `analytics_page_views.view_date` are `is_generated = ALWAYS`, `generation_expression = analytics_dhaka_day(occurred_at)`, but `25`/`24` emit them as plain `click_date date`. | `03-columns.json` vs `25-full-schema-export.sql` (`GENERATED ALWAYS AS` = 0) | Hand-write `GENERATED ALWAYS AS (public.analytics_dhaka_day(occurred_at)) STORED`; create the function **before** the table |
| I-6 | **Enums are absent from the export.** `product_download_sources.provider` and `.status` are `USER-DEFINED`, but `25` emits 0 `CREATE TYPE`. Definitions live only in `migrations/20261209173000_download-sources.sql:8` (`download_provider`, 8 labels) and `:21` (`download_source_status`: `active`, `inactive`, `error`). | `03-columns.json`, `26-app-functions.sql` (`RETURNS TABLE(... provider download_provider, ... status download_source_status ...)`), migration file | Create both types first; the enum label `'insforge_storage'` also needs a decision (X-6) |
| I-7 | **All grants are omitted from the export**, including the deliberate hardening in `migrations/20261016091958_initial-schema.sql:28`: `REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;` and `GRANT EXECUTE … TO authenticated, anon`. Live EXECUTE map: `authenticated` ×12, `anon` ×3 (`activate_license_machine`, `get_product_download_sources_public`, `is_admin`), `project_admin` ×191, `PUBLIC` ×169. | `13-grants-functions.json`, `28-grants-nonowner.sql` | Re-apply explicitly; do not rely on Supabase default privileges |
| I-8 | **`service_role` does not exist on InsForge**, while **`project_admin` does** — `NOLOGIN`, `BYPASSRLS`, and holds `ALL` incl. `REFERENCES`/`TRIGGER`/`TRUNCATE` on 22 objects (154 grant rows). There is therefore no 1:1 mapping target; the dormant `DO $do$ … rolname='service_role'` blocks in the migration history never executed. | `14-roles.json`, `12-grants-tables.json`, `13-grants-functions.json` | Map `project_admin` → Supabase `service_role` deliberately, not wholesale |
| I-9 | **The `on_auth_user_created` trigger is missing from the full export** (0 hits), even though `handle_new_user()` is dumped. It is `AFTER INSERT ON auth.users FOR EACH ROW` — confirmed `AFTER`, not `BEFORE`. | `25-full-schema-export.sql`, `10-triggers.json`, `30-app-triggers.sql:5` | Recreate explicitly after auth schema exists |
| I-10 | **Table privileges are far broader than the policies suggest.** `anon` holds `INSERT/UPDATE/DELETE/SELECT` on 17 tables (incl. `orders`, `licenses`, `profiles`, `site_settings`, `storage_egress_logs`, `product_download_sources`); `authenticated` the same plus 5 more `SELECT`. Only RLS limits them. | `12-grants-tables.json`, `28-grants-nonowner.sql` | Port as-is for parity, then tighten (see U-4) |
| I-11 | **`29-views.sql` contains `;;` terminators** (2 occurrences) inherited from `pg_get_viewdef`. Some SQL endpoints reject the empty statement. | `29-views.sql:15,26` | Normalise before replay |
| I-12 | **`insforge.toml` auth config is stale** — it declares `require_email_verification=false` while live metadata reports `true`. | `00-metadata.json` vs repo config | Trust metadata, not the TOML |

---

## 5. REQUIRES CODE CHANGE (Next.js + Supabase SDK — Task 11)

Quantified blast radius: `.database` appears in **52 files / 190 lines**; `insforge` appears **192 times** across `apps/web`; only **2 files** actually import `@insforge/sdk` (`lib/insforge.ts`, `lib/insforge-server.ts`), so the SDK surface is well isolated but the `.database` namespace is not.

| # | Current code | Supabase equivalent | Sites |
|---|---|---|---|
| X-1 | `client.database.from(...)` / `.rpc(...)` | `client.from(...)` / `client.rpc(...)` — no `.database` namespace | 52 files / 190 lines |
| X-2 | `auth.getCurrentUser()` | `auth.getUser()` / `auth.getSession()` | `lib/auth-context.tsx:117`, `lib/insforge-server.ts:94`, `app/api/admin/download/[productId]/route.ts:35` |
| X-3 | `createClient({ baseUrl, anonKey, accessToken, isServerMode })` | `createClient(url, key, { global: { headers: { Authorization: Bearer … } } })`, or `createServerClient` from `@supabase/ssr` | `lib/insforge-server.ts:39-44` |
| X-4 | Two-step reset: `sendResetPasswordEmail()` → `exchangeResetPasswordToken({email, code})` → `resetPassword({ newPassword, otp: token })` | `resetPasswordForEmail()` → `exchangeCodeForSession()` → `updatePassword()`; the intermediate "exchange OTP for token" step has **no Supabase analogue** | `lib/auth-context.tsx:317, 367, 380` |
| X-5 | `verifyEmail({email, code})` / `resendVerificationEmail()` | `verifyOTP({email, token, type:'email'})` / `resend({ type:'signup' })` | `lib/auth-context.tsx:244, 282` |
| X-6 | Enum label `'insforge_storage'` in `public.download_provider`, switched in `resolve.ts` (`case "insforge_storage"`) | Either keep the label as a neutral token or `ALTER TYPE … RENAME VALUE`. Table is empty (0 rows), so cost is low | `migrations/20261209173000_download-sources.sql:9`, `lib/download/resolve.ts:145` |
| X-7 | Env: `NEXT_PUBLIC_INSFORGE_URL`, `NEXT_PUBLIC_INSFORGE_ANON_KEY`, `INSFORGE_API_KEY` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | `lib/insforge.ts:8-9`, `lib/insforge-server.ts:12-13,57-58` |
| X-8 | `next.config.mjs` image allow-list `hostname: '*.insforge.app'` | Add/replace `*.supabase.co` | `next.config.mjs:8` |
| X-9 | Bearer-token transport: server helper parses `Authorization` (with a dead `insforge_access_token` cookie fallback at `lib/insforge-server.ts:84`); there is **no middleware** and **no server actions** | Supabase SSR cookie helpers are the idiomatic path; the dead fallback can be deleted | verified: 0 middleware files, 0 `"use server"` directives |
| X-10 | `functions/*.ts` use `npm:@insforge/sdk@^0.1.0` and `Deno.env.get("INSFORGE_SERVICE_ROLE_KEY")` | If ever wired: `@supabase/supabase-js@2` + real `service_role` key | see U-5 |
| X-11 | `tests/schema-security-test.sql` inserts `profiles` rows with `gen_random_uuid()` while `profiles.id REFERENCES auth.users(id)` and never inserts into `auth.users`; also declares `v_order2_id` (L20) but uses `v_order_2_id` (L130) | Must be repaired before it can validate the migrated schema | `tests/schema-security-test.sql` |

---

## 6. NOT FOUND

| Item | Search performed | Result |
|---|---|---|
| `add-vendor-cover-url.sql` | repo-wide filename search | **NOT FOUND** |
| `create-site-settings.sql` | repo-wide filename search | **NOT FOUND** |
| Complete `.sql` inventory | repo-wide (excluding `node_modules`) | 13 files = 5 in `migrations/`, 7 in `supabase/audit/`, 1 in `tests/` |
| `service_role` role | `14-roles.json` (16 roles) | **NOT FOUND** |
| `auth.identities` / `auth.sessions` / `auth.refresh_tokens` | `15-auth-schema.json` | **NOT FOUND** |
| `download_providers` table | `02-tables.json` (20 tables) | **NOT FOUND** — confirms the "pending migration" comment in `lib/download/providers.ts` was never applied |
| Next.js middleware | `middleware.{ts,tsx,js}` repo-wide | **NOT FOUND** (0 files) |
| React server actions (`"use server"`) | `apps/web` | **NOT FOUND** (0) |
| `on_auth_user_created` inside `25-full-schema-export.sql` | text search | **NOT FOUND** (0 hits) |

Note: `public_vendors.cover_url` **does** exist live (`29-views.sql:23`), so the capability the knowledge card attributed to `add-vendor-cover-url.sql` is real — but it was applied without a migration file of that name. The card's filenames are fabricated, not merely stale.

---

## 7. NOT ACCESSIBLE

These are gaps in what the approved export could contain. Nothing here was inferred or reconstructed.

| Item | Why |
|---|---|
| Definition of InsForge's `auth.uid()` | It lives in the `auth` schema; `08-functions.json` covered `public` only. 24 policies and 14 function lines depend on it, so its exact claim source is unverified. |
| Definition of `system.update_updated_at()` | `system` schema was never exported. |
| Live enum label sets | `CREATE TYPE` is absent from the export and `03-columns.json` carries no `udt_name`; only the migration's label lists are known. |
| Whether Supabase accepts the FKs into `auth.users` (10 of them) and the `auth.users` trigger | Requires connecting to Supabase, which this phase forbids. The `postgres` role must hold `REFERENCES` on `auth.users` and trigger rights on it. |
| Function-default privileges on Supabase | Whether newly created `public` functions are auto-`EXECUTE`-grantable to `anon`/`authenticated` by default — must be observed at execution time. |
| Deployed InsForge compute functions | `00-metadata.json` reports `"functions": []`. |

---

## 8. UNRESOLVED / NEEDS DECISION

| # | Issue | Evidence | Options |
|---|---|---|---|
| U-1 | **Five NULL-password users.** `total_users=11, verified=11, null_password=5, anonymous=0, project_admins=0`. Their OAuth provider cannot be determined from the export (I-3), and reading row values is out of scope. They remain **unresolved**; no provider was inferred. | `16-auth-user-aggregates.json`, `17-auth-provider-distribution.json` | (a) create identities optimistically per provider, (b) force per-user re-link at first login, (c) grant a narrowly-scoped exception to read the provider field |
| U-2 | **Which admin model is authoritative?** Live `is_admin()` pins admin to one UUID; `migrations/` allows any `profiles.role='admin'`. `profiles` currently has 1 admin / 4 vendor / 6 customer. | `08-functions-app.json`, `18-profile-role-distribution.json` | Port live bodies verbatim (recommended, preserves production behaviour) or normalise to the migration model — must be an explicit choice |
| U-3 | **`enforce_profile_update_guard` treats `auth.uid() IS NULL` as "trusted database session"** to permit role elevation. On Supabase that condition is also true for `service_role` REST calls, not only the SQL editor. | `08-functions-app.json` | Confirm intended privilege boundary before porting; may need an explicit `current_setting('request.jwt.claim.role')` guard |
| U-4 | **`site_settings` grants full `INSERT/UPDATE/DELETE` to `anon`** at table level; RLS restricts writes to `is_admin()` and reads to `key='homepage_hero_animation'`. Table has 7 rows. | `24-missing-tables-ddl.sql:8-15`, `12-grants-tables.json` | Keep parity or tighten during the port |
| U-5 | **Three orphan Deno edge functions.** `functions/activate-license.ts`, `generate-download-url.ts`, `review-manual-payment.ts` are tracked in git but have **zero call sites** in `apps/web` (searched by name, `/functions/`, `functions.invoke`), and InsForge reports 0 deployed functions. They perform direct table writes and duplicate logic that also exists as SQL RPCs. | `git ls-files functions`, `00-metadata.json` | Port, retire, or wire up — needs a product decision |
| U-6 | **Five RPC-capable functions have no invocation in app code**: `is_vendor` (also unused by any policy), `get_product_download_sources_public`, `get_product_download_sources_admin`, `verify_manual_payment`, `activate_license_machine`. `verify_manual_payment` is referenced only in a *comment* (`app/api/checkout/manual/route.ts:27`) claiming an admin endpoint calls it; no such call exists — `functions/review-manual-payment.ts` does the equivalent via direct updates. **This is all the code proves; no business intent is inferred.** | grep across `apps/web` + `functions/`, `13-grants-functions.json` | Port as-is (safe) or prune |
| U-7 | **Email delivery.** `requireEmailVerification=true` and both verification/reset methods are `code`, yet the project's SMTP block is `enabled:false` with empty host/sender. InsForge evidently sends via a platform path; the Supabase project needs its own SMTP and will impose its own Free-plan send limits. | `00-metadata.json` (auth.smtpConfig) | Configure SMTP + templates before cutover |
| U-8 | **Three zero-byte storage objects** (`public-assets/thumbnails/beeejoy-test-software-…png`, `…/full-flow-test.png`, `software-packages/releases/beeejoy-test-software-v1.0.0.zip`) have empty `mime_type` and 0 KB — evidently test artefacts. | `23-storage-objects-manifest.json` | Migrate as-is or exclude |

---

## 9. Auth differences (Task 7)

| Aspect | InsForge (verified) | Supabase | Verdict |
|---|---|---|---|
| `auth.users` columns | 10, incl. `password`, `profile`, `metadata`, `is_project_admin`, `is_anonymous` | GoTrue: `encrypted_password`, `raw_user_meta_data`, `email_confirmed_at`, … | **INCOMPATIBLE** (I-2) |
| OAuth linkage | none stored | `auth.identities` | **NOT FOUND / unresolved** (I-3, U-1) |
| Profile bootstrap trigger | `on_auth_user_created` = `AFTER INSERT ON auth.users` → `handle_new_user()` | same pattern supported | **REWRITE FUNCTION BODY** (I-1) |
| `AFTER` vs `BEFORE` | `AFTER INSERT` — meaning `handle_new_user()` cannot abort user creation; if it fails, the user row survives without a profile | identical semantics | behavioural parity, but the failure mode is the same and must be monitored |
| `is_admin()` | single hardcoded UUID (live) | n/a | decision U-2 |
| Password hash format | bcrypt `$2b$` identified in Phase 1; **no hash values exported** | GoTrue expects bcrypt | importable in principle; requires a value export that this approval excludes |

## 10. Storage (Task 8)

Verified from the manifest only — **no object bytes were downloaded**.

| Bucket | Public | Objects | Size | Key prefixes |
|---|---|---|---|---|
| `public-assets` | **true** | 77 | 33,689 KB | `avatars/` 33, `thumbnails/` 31, `branding/` 6, `covers/` 4, `videos/` 2, `animations/` 1 |
| `software-packages` | **false** | 5 | 6,564 KB | `releases/` 5 |

Total 82 objects / 40,253 KB ≈ 39.3 MB. MIME mix: `image/webp` 28, `image/png` 21, `image/jpeg` 15, `application/octet-stream` 8, `application/x-zip-compressed` 4, empty 3, `video/mp4` 2, `video/webm` 1. Largest object 5,244 KB (`software-packages/releases/bijoy52-1796889740531.zip`).

Migration requirements:
1. Create the two buckets with matching public/private flags; Supabase models this as bucket `public` boolean, same as here.
2. Preserve key paths verbatim — DB columns store paths, not URLs (`software_releases.storage_path`, `product_download_sources.config->>'path'`), and `resolve.ts` signs them at request time. Renaming keys would silently break downloads.
3. Transfer via S3-compatible copy (InsForge Storage exposes an S3 endpoint; `storage.s3_access_keys` exists in the schema per `20-storage-schema.json` and was deliberately never read) rather than download/upload, to avoid re-encoding.
4. Supabase enforces per-bucket file-type/size limits and a Free-plan storage ceiling — must be confirmed on the target project at execution time (NOT ACCESSIBLE).
5. `storage.objects` schemas differ (`20-storage-schema.json` shows no `bucket_id`/`buckets.id`), so **only object bytes + key paths migrate**; Supabase regenerates its own metadata rows.
6. Re-evaluate the `external:<provider>` pseudo-bucket convention written by `logEstimatedEgress` (`lib/download/resolve.ts:276`) — it stores a provider tag in a column named `bucket`, which must not be confused with a real Supabase bucket.
7. The 3 zero-byte objects (U-8) need an explicit decision.

---

## 11. Corrections to the Phase 1.5 `README.md`

Two entries in the existing manifest's gap table are wrong and should be treated as superseded by §2.3 above:

- "**`CREATE FUNCTION` ❌ not emitted despite `--include-functions`**" — **incorrect.** `25-full-schema-export.sql` contains 21 `CREATE OR REPLACE FUNCTION` statements. The original census used the pattern `CREATE FUNCTION`, which misses `CREATE OR REPLACE FUNCTION`.
- "**`CREATE VIEW` ❌ not emitted despite `--include-views`**" — **incorrect.** Both views are present.

The remaining gap-table rows (CHECK constraints, enums, GRANT/REVOKE, `COMMENT ON`, triggers, and now generated columns and sequence values) are confirmed correct by this phase.

---

## 12. Proposed migration sequence — NOT EXECUTED

Ordering constraints are driven by three hard dependencies: the enum types must precede `product_download_sources`; `analytics_dhaka_day()` must precede the two generated columns; and the auth trigger must follow both `auth.users` and `handle_new_user()`.

1. **Decisions first** — resolve U-1 (5 password-less users), U-2/U-3 (admin model), U-4 (anon DML), U-6 (unused RPCs), U-8 (zero-byte objects). Nothing below should start before U-1 and U-2 are answered.
2. Provision the Supabase project; enable `pgcrypto` and `vector`; confirm `postgres` holds `REFERENCES`/trigger rights on `auth.users` (§7).
3. Create both **enums** (`download_provider`, `download_source_status`) — decision X-6 applied to the `'insforge_storage'` label.
4. Create **`analytics_dhaka_day()`** first, then the 20 **tables**, writing `click_date` / `view_date` as `GENERATED ALWAYS AS (public.analytics_dhaka_day(occurred_at)) STORED` — do **not** take those two column definitions from `25`.
5. Apply **constraints** from `04-constraints.json` — specifically the 42 CHECK constraints that `db export` omits, plus FK/UNIQUE.
6. Apply **indexes** (`25` / `05-indexes.json`), including the partial unique indexes for `membership_payments`.
7. Create the remaining **20 app functions** from `26-app-functions.sql`, with `handle_new_user()` rewritten per I-1 and the `is_admin()` body chosen per U-2.
8. Create the **2 views** from `29-views.sql` after fixing the `;;` terminators (I-11).
9. Enable RLS on all 20 tables and apply **46 policies** from `27-policies.sql`.
10. Apply **grants** from `28-grants-nonowner.sql` plus the function EXECUTE map from `13-grants-functions.json` (12 authenticated / 3 anon) and the `REVOKE … FROM PUBLIC` hardening; replace `project_admin` targets with `service_role` per I-8, and drop the dormant `service_role` DO-blocks.
11. Create the **8 portable triggers** only (`30-app-triggers.sql` lines 5–12); skip lines 1–4 (I-4).
12. **Users**: create GoTrue accounts per the U-1 decision, then backfill `public.profiles` in user-id order. Do not rely on `on_auth_user_created` for already-imported users.
13. **Data**: load the 12 populated tables in FK order — `profiles`, `vendors`, `categories`, `products`, `site_settings`, `software_releases`, `free_download_controls`, `membership_payments`, `storage_egress_logs`, then the three `analytics_*` tables — total 660 rows; the 8 empty tables need no load step.
14. **Sequences**: `setval('analytics_download_clicks_id_seq', 12)` and `setval('analytics_page_views_id_seq', 717)`.
15. **Storage**: create buckets, copy 82 objects preserving keys (§10), skip/keep the 3 zero-byte files per U-8.
16. **Application**: X-1 … X-11 (SDK swap, `.database` removal across 52 files, auth method renames, reset-flow rework, env vars, `next.config.mjs` image host).
17. **Verify** with a repaired `tests/schema-security-test.sql` (X-11) before any production traffic; compare row counts against `00-metadata.json`.
18. Cut over; keep InsForge read-only as the rollback reference.

---

**Phase 2 complete. Stopping here.** No connection was made to InsForge or Supabase, no application file, migration, or environment value was modified, no database object was created, and nothing was committed or pushed. The working tree is unchanged from the end of Phase 1.5 (the 7 pre-existing `M` files under `apps/web` and the untracked scratch/`tmp-*` entries are all untouched). The only filesystem writes in this phase are inside `supabase/audit/`: this report, plus the §11 corrections applied to `README.md`.
