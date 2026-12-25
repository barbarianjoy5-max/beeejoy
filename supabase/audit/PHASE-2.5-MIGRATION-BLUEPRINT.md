# Phase 2.5 — Verified Supabase Migration Blueprint

Generated: 2026-12-25
Primary reference: the **live export** in `supabase/audit/` (Phase 1.5), *not* `migrations/`.
Built from: `PHASE-2-COMPATIBILITY-REPORT.md` + artifacts `00`–`30`. No database connection was made in this phase.

**Status: design document only. No migration files created, no code changed, no object created, nothing committed.**

---

## 1. Verified source-of-truth inventory

### 1.1 Authoritative — use these

| Object class | Count | Authoritative artifact | Why |
|---|---|---|---|
| Tables (`public`) | **20** | `02-tables.json`, `25-full-schema-export.sql` | live |
| Columns | **215** on tables (+16 on the 2 views = 231) | `03-columns.json` | only source carrying `is_generated` |
| Constraints | **103** = 28 FK + 20 PK + 42 CHECK + 13 UNIQUE | `04-constraints.json` | `25` omits all 42 CHECK |
| Indexes | **80** rows = 43 explicit + 37 constraint-backed | `05-indexes.json` | live |
| Sequences | **2** (`…_id_seq` = 12, 717) | `06-sequences.json` | `25` has no `SETVAL` |
| Views | **2** | `07-views.json`, `29-views.sql` | fix `;;` first |
| App functions | **21** (of 187 in `public`) | `08-functions-app.json`, `26-app-functions.sql` | live bodies, incl. drifted ones |
| Extensions | **6** | `09-extensions.json` | |
| Triggers | **43**, of which **12** in `public`+`auth`, **8 portable** | `10-triggers.json`, `30-app-triggers.sql` | `25` omits `on_auth_user_created` |
| RLS policies | **46** | `11-policies.json`, `27-policies.sql` | |
| Grants | 295 table + 375 function rows | `12`/`13-grants-*.json`, `28-grants-nonowner.sql` | `25` has 0 GRANT/REVOKE |
| Roles | 16 | `14-roles.json` | proves `service_role` absent |
| Drifted-table DDL | 3 | `24-missing-tables-ddl.sql` + `03` + `04` | not in any migration |
| Row counts | 660 rows / 12 populated tables | `00-metadata.json` | |
| Storage | 2 buckets, 82 objects | `21-storage-buckets.json`, `23-storage-objects-manifest.json` | |
| Auth config | providers, code-based verify/reset, min length 6 | `00-metadata.json` | supersedes `insforge.toml` |

### 1.2 Explicitly **not** authoritative

| Source | Defect |
|---|---|
| `migrations/*.sql` (5 files, 230 statements) | Missing 3 tables, 4 functions, 6 policies; contains **outdated bodies** for `is_admin()` and `enforce_profile_update_guard()` (§5.3) |
| `25-full-schema-export.sql` alone | Omits 42 CHECK constraints, both enums, all GRANT/REVOKE, `COMMENT ON`, sequence values, and **flattens the 2 generated columns**; omits the `auth.users` trigger |
| `30-app-triggers.sql` | Lines 1–4 target InsForge platform tables that will not exist |
| `29-views.sql` | `;;` terminators (2) |
| `insforge.toml` | `require_email_verification=false` contradicts live `true` |
| Knowledge-card filenames `add-vendor-cover-url.sql`, `create-site-settings.sql` | **NOT FOUND** — fabricated names |

---

## 2. Table-by-table migration mapping

Legend — **PK**: primary key column; **FK**: outgoing foreign keys (`ON DELETE`); **Idx**: index rows; **Pol**: RLS policies; **Rows**: live count from `00-metadata.json`.

| # | Table | Cols | PK | FK targets | Idx | Pol | Rows | Migration notes |
|---|---|---|---|---|---|---|---|---|
| 1 | `profiles` | 8 | `id` | `auth.users(id)` CASCADE | 2 | 3 | 11 | `id` must receive imported GoTrue uuids. Guard trigger depends on admin UUID |
| 2 | `vendors` | 22 | `id` | `auth.users(id)` RESTRICT | 7 | 4 | 5 | 4 vendor profiles vs 5 vendor rows — reconcile at load |
| 3 | `categories` | 7 | `id` | — | 3 | 2 | 8 | |
| 4 | `products` | 17 | `id` | `categories` SET NULL, `vendors` CASCADE | 6 | 4 | 11 | |
| 5 | `software_releases` | 11 | `id` | `products` CASCADE | 4 | 1 | 1 | holds `storage_path` → bucket keys |
| 6 | `orders` | 10 | `id` | `auth.users(id)` RESTRICT | 5 | 4 | 0 | |
| 7 | `order_items` | 8 | `id` | `orders` CASCADE, `products` RESTRICT, `software_releases` SET NULL, `vendors` RESTRICT | 4 | 4 | 0 | 3 app triggers attach here |
| 8 | `licenses` | 13 | `id` | `auth.users` RESTRICT, `orders` RESTRICT, `products` RESTRICT | 7 | 2 | 0 | |
| 9 | `license_activations` | 8 | `id` | `licenses` CASCADE | 4 | 2 | 0 | |
| 10 | `manual_payment_submissions` | 11 | `id` | `orders` CASCADE, `auth.users` SET NULL | 4 | 3 | 0 | nested PostgREST embedding used by `app/account/orders/page.tsx` |
| 11 | `product_download_sources` | 16 | `id` | `products` CASCADE | 6 | 3 | 0 | **requires both enums first**; `trg_enforce_single_primary_download` |
| 12 | `storage_egress_logs` | 10 | `id` | `product_download_sources` SET NULL, `auth.users` SET NULL, `products` SET NULL | 5 | 2 | 10 | ⚠ see §7.4 — anon-writable |
| 13 | `storage_quota_alerts` | 9 | `id` | — | 2 | 1 | 0 | |
| 14 | `free_download_controls` | 7 | `id` | `auth.users` SET NULL | 1 | 2 | 1 | |
| 15 | `analytics_visitors` | 3 | **`visitor_id`** | — | 2 | 1 | 211 | text PK, not uuid |
| 16 | `analytics_page_views` | 7 | `id` (bigint `nextval`) | — | 4 | 1 | 378 | **generated `view_date`** (§3) |
| 17 | `analytics_download_clicks` | 9 | `id` (bigint `nextval`) | `product_download_sources` SET NULL, `products` SET NULL | 3 | 1 | 11 | **generated `click_date`** (§3) |
| 18 | **`site_settings`** | 3 | **`key` (text)** | — | 1 | 2 | 7 | *drifted* — `24-missing-tables-ddl.sql:8-15` |
| 19 | **`membership_payments`** | 22 | `id` | `auth.users` RESTRICT (`user_id`), `auth.users` NO ACTION (`reviewed_by`), `vendors` RESTRICT | 7 | 2 | 6 | *drifted* — `24:18-38`; 2 partial unique indexes (§4.3) |
| 20 | **`seller_withdrawals`** | 14 | `id` | `auth.users` SET NULL (`processed_by`), `vendors` RESTRICT | 3 | 2 | 0 | *drifted* — `24:41-58` |

Column totals reconcile: 215 table columns; 28 FK; 20 PK; 13 UNIQUE; 42 CHECK; 80 index rows; 46 policies — all match `03`/`04`/`05`/`11`.

### 2.1 Load order (FK-safe)

`auth.users` (§9) → `profiles` → `vendors` → `categories` → `products` → `software_releases` → `free_download_controls` → `membership_payments` → `storage_egress_logs` → `analytics_visitors` → `analytics_page_views` → `analytics_download_clicks`.
The 8 empty tables (`licenses`, `license_activations`, `orders`, `order_items`, `manual_payment_submissions`, `product_download_sources`, `seller_withdrawals`, `storage_quota_alerts`) need schema only, no data step.

---

## 3. Generated column corrections

Live truth (`03-columns.json`, `is_generated = ALWAYS`):

| Column | Generation expression | Constraint |
|---|---|---|
| `analytics_download_clicks.click_date` | `analytics_dhaka_day(occurred_at)` | `GENERATED ALWAYS … STORED` |
| `analytics_page_views.view_date` | `analytics_dhaka_day(occurred_at)` | `GENERATED ALWAYS … STORED` |

**Defect being corrected:** `25-full-schema-export.sql` emits both as plain `click_date date` / `view_date date` (case-sensitive search for `GENERATED ALWAYS AS` = **0 hits**). Replaying it yields ordinary writable columns, so the UTC+6 day bucketing stops being derived and every analytics query in `analytics_report` / the index `uq_analytics_pv_visitor_path_day` silently changes meaning.

**Required form (PROPOSED, not created):**

```sql
-- PROPOSED. analytics_dhaka_day() MUST be created before these tables.
click_date date GENERATED ALWAYS AS (public.analytics_dhaka_day(occurred_at)) STORED
view_date  date GENERATED ALWAYS AS (public.analytics_dhaka_day(occurred_at)) STORED
```

Supporting facts, verified:
- `analytics_dhaka_day(timestamptz) RETURNS date` is `LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT`, `SET search_path TO 'pg_catalog','pg_temp'`, body `SELECT DATE '1970-01-01' + FLOOR((EXTRACT(EPOCH FROM p_instant) + 21600) / 86400)::int` — source `08-functions-app.json`. Its IMMUTABILITY is what permits a generated column; the epoch arithmetic deliberately avoids non-immutable `AT TIME ZONE`.
- Because it is a **user-defined** function in the expression, the creation order is fixed: function → table. `25` puts tables first, so §13 ordering must be respected.
- `INSERT`/`COPY` must not supply values for these columns; `GENERATED` columns are excluded from inserts automatically.
- Indexes depending on them (4 on `analytics_page_views`, 1 composite on `analytics_download_clicks`) must be created **after** the tables.

---

## 4. Enums, sequences, constraints and views

### 4.1 Enums (absent from `25`; source is `migrations/20261209173000_download-sources.sql`)

| Type | Labels | Used by |
|---|---|---|
| `public.download_provider` | `insforge_storage`, `vercel_blob`, `google_drive`, `mega`, `pixeldrain`, `gofile`, `up4ever`, `custom_url` | `product_download_sources.provider`; return type of `get_product_download_sources_{admin,public}` |
| `public.download_source_status` | `active`, `inactive`, `error` | `product_download_sources.status` |

⚠ **NOT ACCESSIBLE:** the live label set was never exported (`CREATE TYPE` = 0 in `25`; `03-columns.json` carries no `udt_name`). The label lists above come from the migration file only. Before creating them on Supabase, confirm against live `pg_enum` — an ad hoc `ALTER TYPE … ADD VALUE` would otherwise be lost, exactly like the drifted tables.

**Decision required, not assumed:** the label `'insforge_storage'` names the source platform. It appears in `lib/download/resolve.ts:145` (`case "insforge_storage"`). `product_download_sources` has **0 rows**, so renaming is data-free. Options: (a) keep the literal and treat it as "Supabase Storage" (zero code churn, misleading name), (b) `ALTER TYPE … RENAME VALUE`, (c) add a new label and migrate. Not chosen here.

### 4.2 Sequences

`analytics_download_clicks_id_seq` last_value **12**, `analytics_page_views_id_seq` last_value **717** (`06-sequences.json`). `25` creates both sequences but emits **no** `SETVAL`/`ALTER SEQUENCE` → must be re-synced after data load. Note 717 > 378 live rows, so rows have been deleted; blindly setting to `max(id)` would be wrong.

### 4.3 Constraints that the export loses

All **42 CHECK** constraints exist only in `04-constraints.json`. Examples verified from that artifact:
- `seller_withdrawals_amount_bdt_check` — `CHECK (amount_bdt <> 'NaN'::numeric AND amount_bdt > 0.00 AND amount_bdt <= 10000000.00)`
- `membership_payments_status_check` — `CHECK (status = ANY (ARRAY['pending','paid_pending_review','approved','rejected',…]))`
- `site_settings` has **no** CHECK at all — only `site_settings_pkey PRIMARY KEY (key)`

13 UNIQUE constraints plus partial unique indexes on `membership_payments`:
`uq_membership_payments_active_vendor_plan … WHERE status = ANY(ARRAY['pending','paid_pending_review'])`, `uq_membership_payments_gateway_txn … WHERE gateway_txn_id IS NOT NULL`, `membership_payments_reference_key`.

`COMMENT ON` statements: 0 in the export — recover from `01-migrations-applied.json` where desired (optional).

### 4.4 Views

`public_software_releases` (10 cols) and `public_vendors` (6 cols) — plain projections over live tables, no platform references → portable as written (`29-views.sql`), after removing the trailing `;;`.

---

## 5. Function mapping (21 app functions)

All bodies from `08-functions-app.json`; the same 21 appear in `25`/`26-app-functions.sql`. 19 are `SECURITY DEFINER`; the 2 exceptions are `analytics_report` and `analytics_dhaka_day` (`prosecdef=False`).

| # | Function | Kind / volatility | EXECUTE granted to | Called from code? | Action |
|---|---|---|---|---|---|
| 1 | `is_admin()` | sql, STABLE, SECDEF | anon, authenticated, PUBLIC? → **revoked from PUBLIC in migration** | via 34 policies; `is_admin` in tmp script | **PORT VERBATIM** (§5.2) |
| 2 | `is_vendor()` | plpgsql, STABLE, SECDEF | authenticated | **no reference** in code or any policy | port as-is; flag §12 |
| 3 | `handle_new_user()` | plpgsql trigger, SECDEF | — (trigger) | trigger | **REWRITE** (§9.2) |
| 4 | `analytics_dhaka_day(timestamptz)` | sql, IMMUTABLE, STRICT | — | generated columns | port verbatim, **before tables** |
| 5 | `analytics_report(date,date)` | sql, STABLE | authenticated | `.rpc` `app/api/admin/analytics/route.ts:42` | port verbatim |
| 6 | `enforce_profile_update_guard()` | plpgsql trigger, SECDEF | — | trigger | **REDESIGN** (§5.3) |
| 7 | `enforce_order_item_guard()` | plpgsql trigger, SECDEF | — | trigger | port verbatim |
| 8 | `enforce_order_update_guard()` | plpgsql trigger, SECDEF | — | trigger | port verbatim |
| 9 | `enforce_single_primary_download()` | plpgsql trigger, SECDEF | — | trigger | port verbatim |
| 10 | `enforce_vendor_update_guard()` | plpgsql trigger, SECDEF | — | trigger | port verbatim |
| 11 | `recalculate_order_total()` | plpgsql trigger, SECDEF | — | trigger | port verbatim |
| 12 | `validate_order_item_data()` | plpgsql trigger, SECDEF | — | trigger | port verbatim |
| 13 | `log_storage_egress(8 args)` | plpgsql, SECDEF; uses `pg_notify('storage_quota_alert', …)` | authenticated | `.rpc` `lib/download/resolve.ts:308` | port verbatim; add listener or drop (§7.4) |
| 14 | `get_product_download_sources_public(uuid)` | plpgsql SECDEF, `RETURNS TABLE(… download_provider, … download_source_status …)` | anon, authenticated | **no `.rpc` call site** | port; needs enums first |
| 15 | `get_product_download_sources_admin(uuid)` | plpgsql SECDEF, `RETURNS TABLE(…, config jsonb, …)` | authenticated | **no `.rpc` call site** | port; needs enums first |
| 16 | `verify_manual_payment(uuid,text,text)` | plpgsql SECDEF; only app function depending on **pgcrypto** | authenticated | **no `.rpc` call site** | port; needs `pgcrypto` enabled |
| 17 | `activate_license_machine(6 args)` | plpgsql SECDEF | anon, authenticated | **no `.rpc` call site** | port |
| 18 | `approve_membership_payment(uuid,text)` | plpgsql SECDEF — **drifted, absent from migrations** | authenticated | `.rpc` `app/api/admin/membership-payments/route.ts:88-89` | port verbatim |
| 19 | `reject_membership_payment(uuid,text)` | plpgsql SECDEF — **drifted** | authenticated | same route (`rpcName` ternary) | port verbatim |
| 20 | `request_seller_withdrawal(uuid,numeric,text,text,jsonb)` | plpgsql SECDEF — **drifted** | authenticated | `.rpc` `app/api/seller/withdrawals/route.ts:156` | port verbatim |
| 21 | `admin_update_seller_withdrawal(uuid,text,text,text,text)` | plpgsql SECDEF — **drifted** | authenticated | `.rpc` `app/api/admin/withdrawals/route.ts:136` | port verbatim |

Verified platform-neutrality of these bodies (grep over `26-app-functions.sql`): `auth.users` → **0 lines**, `storage.` → **0**, `http.`/`net.`/`dblink` → **0**, `project_admin`/`is_project_admin` → **0**, `search_path` pinned → **21 lines**. Only `handle_new_user()` touches InsForge-only columns (`profile->>`, `metadata->>`, 1 line each).

### 5.2 Admin restriction — preserve exactly

Verified live definition (`08-functions-app.json`, also `26-app-functions.sql:571`, `25-full-schema-export.sql:998`):

```sql
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND id = 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'::uuid
          AND role = 'admin'
    );
$function$
```

**Directive:** port verbatim. The UUID `e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d` must **not** be invented, rotated, parameterised, or substituted. Do **not** fall back to the `migrations/20261016091958_initial-schema.sql:13` version, which omits the UUID pin and would let any `role='admin'` profile become admin.

Everywhere this value is duplicated (all 5 sites must stay in sync):

| Site | Reference |
|---|---|
| `apps/web/lib/insforge-server.ts:74` | `SINGLE_ADMIN_UUID` (server gate in `getAuthenticatedAdmin`) |
| `apps/web/lib/auth-context.tsx:439` | client-side |
| `apps/web/app/api/admin/download/[productId]/route.ts:9` | route guard |
| `public.is_admin()` | live DB (drifted from migrations) |
| `public.enforce_profile_update_guard()` | live DB (drifted from migrations) |

### 5.3 `enforce_profile_update_guard()` — analysis and proposed Supabase version

**Live behaviour** (`08-functions-app.json`; the migration text at `20261016091958_initial-schema.sql:90` is a different, 8-line function):

1. Blocks changes to `NEW.id` / `NEW.email`.
2. If `OLD.id = <admin UUID>`:
   - if `auth.uid()` is non-null and ≠ admin → `RAISE` "Unauthorized attempt to modify the Admin account";
   - if `auth.uid()` **IS NULL** → freezes `full_name`/`avatar_url`/`phone`, forces `role := 'admin'`, returns — described in-source as the "SQL Editor" path;
   - else (the admin editing self) → forces `role := 'admin'`.
3. Blocks any other row from acquiring `role = 'admin'`.
4. Blocks self role-change unless `is_admin()`.

**Why the NULL branch is unsafe to copy.** The predicate `auth.uid() IS NULL` conflates three different situations:

| Context | `auth.uid()` | Live branch taken | Correct? |
|---|---|---|---|
| SQL editor / direct psql maintenance | NULL | elevated | intended |
| REST call with `service_role` key (no user JWT sub) | NULL | **elevated** | **not intended** — server routes use the privileged key daily |
| REST call by `anon`/`authenticated` whose JWT has no usable `sub` (mis-issued token, or a claim layout Supabase parses differently than InsForge did) | NULL | **elevated** | **fail-open** |

Combined with requirement 8 — InsForge's `auth.uid()` implementation is **NOT ACCESSIBLE** (it lives in the `auth` schema; only `public` functions were exported), and 24 policies plus 14 function lines depend on it — a fail-open NULL branch must not survive the migration. This is the concrete reason the two platforms' `auth.uid()` must be treated as different until proven equal.

**PROPOSED Supabase implementation** (design only; not written to any `.sql` file):

```sql
-- PROPOSED — design reference only, DO NOT execute yet.
CREATE OR REPLACE FUNCTION public.enforce_profile_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_claims   jsonb;
  v_jwt_role text;
  v_uid      uuid;
  v_admin    constant uuid := 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'::uuid;  -- preserved, verbatim
  v_direct   boolean;
BEGIN
  -- 0. No identity mutation of any kind
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Profile identity fields cannot be changed';
  END IF;

  -- Classify the execution context explicitly instead of using "auth.uid() IS NULL"
  v_claims   := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_jwt_role := coalesce(v_claims->>'role',
                         nullif(current_setting('request.jwt.claim.role', true), ''));
  v_uid      := auth.uid();
  v_direct   := (v_claims IS NULL) AND (v_jwt_role IS NULL);   -- true SQL session, no PostgREST request at all

  -- 1. FAIL CLOSED: a REST request from anon/authenticated that carries no user id is
  --    a malformed/unverifiable token, never a maintenance session.
  IF (v_jwt_role IN ('anon','authenticated')) AND v_uid IS NULL THEN
    RAISE EXCEPTION 'Rejected profile update: request role % without a verified user id', v_jwt_role;
  END IF;

  -- 2. service_role is NOT treated as a maintenance session.
  --    It may write data, but it may not change roles or the admin row.
  IF v_jwt_role = 'service_role' THEN
    NEW.role := OLD.role;
    IF OLD.id = v_admin THEN
      RAISE EXCEPTION 'The admin profile cannot be modified via service_role';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- 3. The sole-admin row
  IF OLD.id = v_admin THEN
    IF NOT v_direct AND v_uid IS DISTINCT FROM v_admin THEN
      RAISE EXCEPTION 'Unauthorized attempt to modify the Admin account';
    END IF;
    IF v_direct AND (
         NEW.full_name  IS DISTINCT FROM OLD.full_name OR
         NEW.avatar_url IS DISTINCT FROM OLD.avatar_url OR
         NEW.phone      IS DISTINCT FROM OLD.phone) THEN
      RAISE EXCEPTION 'Admin personal fields cannot be modified in a database session';
    END IF;
    NEW.role := 'admin';
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- 4. Never create another admin — direct session excepted only for an existing admin row,
  --    which cannot happen here because OLD.id <> v_admin.
  IF NEW.role = 'admin' AND OLD.role IS DISTINCT FROM 'admin' THEN
    IF NOT v_direct THEN
      RAISE EXCEPTION 'Additional admin accounts cannot be created';
    END IF;
  END IF;

  -- 5. No self role escalation
  IF v_uid IS NOT NULL AND v_uid = OLD.id AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'You cannot change your own role';
    END IF;
  END IF;

  -- 6. Defence in depth: a non-admin actor can never write a role it does not already hold
  IF NOT public.is_admin() THEN
    NEW.role := OLD.role;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
```

Preserved invariants: admin UUID unchanged; sole-admin rule kept; identity immutability kept; "no additional admin" kept; non-admins pinned to `OLD.role`.
Changed: NULL `auth.uid()` no longer implies trust; `service_role` explicitly de-privileged for role/admin writes; malformed tokens fail closed; step 6 closes the gap the migration version had.

⚠ **Assumptions to verify at execution (NOT ACCESSIBLE now):** (a) Supabase sets `request.jwt.claims` for every PostgREST request including `service_role`; (b) direct SQL sessions leave it unset; (c) the repo already assumes this GUC convention in `tests/schema-security-test.sql` (`set_config('request.jwt.claim.sub', …)`), which corroborates but does not prove it. Each must be exercised on the target project before this trigger is enabled. Also note: as a `SECURITY DEFINER` trigger it runs as owner and bypasses nothing by itself — RLS still governs whether the UPDATE is attempted at all.

---

## 6. Trigger mapping — 8 portable vs 4 platform-specific

Source: `10-triggers.json` (43 rows), `30-app-triggers.sql`. Of the 43, **31** are InsForge platform triggers on `payments_*`, `memories`, `compute_services`, `realtime_*`, `schedules_*`, `secrets`, `database_*`, `runs`, `definitions`, `channels`, `audit_logs`, `message_notify`, `cron_job_cache_invalidate` — **none are ours to migrate**.

### 6.1 Portable — recreate on Supabase (8)

| Trigger | Table | Event | Function | `30-app-triggers.sql` line |
|---|---|---|---|---|
| `on_auth_user_created` | `auth.users` | **AFTER INSERT** FOR EACH ROW | `handle_new_user()` | 5 |
| `trg_order_item_guard` | `public.order_items` | BEFORE UPDATE | `enforce_order_item_guard()` | 6 |
| `trg_recalculate_order_total` | `public.order_items` | AFTER INSERT OR DELETE OR UPDATE | `recalculate_order_total()` | 7 |
| `trg_validate_order_item` | `public.order_items` | BEFORE INSERT | `validate_order_item_data()` | 8 |
| `trg_order_update_guard` | `public.orders` | BEFORE UPDATE | `enforce_order_update_guard()` | 9 |
| `trg_enforce_single_primary_download` | `public.product_download_sources` | BEFORE INSERT OR UPDATE | `enforce_single_primary_download()` | 10 |
| `trg_profile_update_guard` | `public.profiles` | BEFORE UPDATE | `enforce_profile_update_guard()` | 11 |
| `trg_vendor_update_guard` | `public.vendors` | BEFORE UPDATE | `enforce_vendor_update_guard()` | 12 |

Verified: `on_auth_user_created` is **AFTER**, not BEFORE (correcting the pre-Phase-1.5 claim). Consequence carried forward: a failing `handle_new_user()` cannot prevent user creation, so an account can exist without a `profiles` row — the same failure mode must be monitored post-migration, and `lib/auth-context.tsx:100-110` already tolerates a missing profile by substituting a default object.

### 6.2 Excluded — InsForge-only (4)

`update_config_updated_at` (`auth.config`), `update_custom_oauth_configs_updated_at` (`auth.custom_oauth_configs`), `update_email_otps_updated_at` (`auth.email_otps`), `update_oauth_configs_updated_at` (`auth.oauth_configs`) — all `BEFORE UPDATE … EXECUTE FUNCTION system.update_updated_at()`. Neither the tables nor the `system` schema exist on Supabase. **Delete lines 1–4** before replay; Supabase manages `updated_at` for its own auth tables.

---

## 7. RLS / security migration plan

### 7.1 Policy dependency map

46 policies; `ENABLE ROW LEVEL SECURITY` on all 20 tables; **0** tables use `FORCE ROW LEVEL SECURITY`. Role targets: `{public}` ×42, `{authenticated}` ×4 (the drifted `membership_payments` ×2 and `seller_withdrawals` ×2 — a deliberate tightening applied ad hoc). Command mix: SELECT 19, ALL 15, INSERT 6, UPDATE 4, DELETE 2.

**Dependency on `auth.uid()`: 24 of 46 policies.** Dependency on `is_admin()`: 34 of 46. Only 2 policies are unguarded by either (`qual='true'` public reads on `categories`, `free_download_controls`) — plus `storage_egress_logs` INSERT (`WITH CHECK (true)`, see §7.4).

| Table | Pol | use `auth.uid()` | use `is_admin()` | Table | Pol | use `auth.uid()` | use `is_admin()` |
|---|---|---|---|---|---|---|---|
| analytics_download_clicks | 1 | 0 | 1 | orders | 4 | 3 | 2 |
| analytics_page_views | 1 | 0 | 1 | product_download_sources | 3 | 1 | 1 |
| analytics_visitors | 1 | 0 | 1 | products | 4 | 3 | 4 |
| categories | 2 | 0 | 1 | profiles | 3 | 2 | 1 |
| free_download_controls | 2 | 0 | 1 | seller_withdrawals | 2 | 1 | 1 |
| license_activations | 2 | 1 | 2 | site_settings | 2 | 0 | 1 |
| licenses | 2 | 1 | 2 | software_releases | 1 | 1 | 1 |
| manual_payment_submissions | 3 | 2 | 2 | storage_egress_logs | 2 | 0 | 1 |
| membership_payments | 2 | 1 | 2 | storage_quota_alerts | 1 | 0 | 1 |
| order_items | 4 | 3 | 2 | vendors | 4 | 3 | 3 |

Full per-policy detail (name, command, roles, flags) is reproduced verbatim in `27-policies.sql` and `11-policies.json`; both are already Supabase-shaped text, so the mechanical migration is a replay, not a rewrite.

### 7.2 `auth.uid()` must be treated as unverified, not equivalent

Requirement 8, applied concretely. Post-migration, 24 policies will evaluate **Supabase's** `auth.uid()` and 14 function lines will too, while all 46 were authored and tuned against **InsForge's**. The export cannot show what InsForge's version reads — `auth.uid()` lives in the `auth` schema and `08-functions.json` covered `public` only.

Therefore, as a **blocking pre-execution step** rather than an assumption:
1. After deploying the auth plumbing (§9), issue one authenticated and one anonymous request per affected table and capture the value Supabase's `auth.uid()` returns; compare to the token subject.
2. Assert `auth.uid()` is NULL for `anon`, equals the user uuid for `authenticated`, and equals NULL for `service_role`.
3. Re-run the (repaired) `tests/schema-security-test.sql` — it already drives policies via `set_config('request.jwt.claim.sub', …)`, which is the Supabase convention and gives a ready-made harness.
4. Treat any policy returning 0 rows, or unexpectedly returning rows, as a claim-shape mismatch, not as data loss.

Risk if skipped: 24 policies silently evaluate to NULL comparisons → `auth.uid() = x` becomes false, so legitimate users lose access (fail-closed, visible) — except `storage_egress_logs`/public reads, which are unaffected. The guard redesign in §5.3 additionally turns a previously fail-open path into a fail-closed one.

### 7.3 Role mapping

| InsForge | Count | Supabase target |
|---|---|---|
| `anon` (NOLOGIN) | exists | `anon` ✓ same name |
| `authenticated` (NOLOGIN) | exists | `authenticated` ✓ same name |
| `project_admin` — NOLOGIN, **BYPASSRLS**, `ALL` on 22 objects incl. `REFERENCES`/`TRIGGER`/`TRUNCATE` (154 grant rows), `EXECUTE` on 191 functions | exists | **`service_role`** — but deliberately, object by object, not wholesale |
| `service_role` | **NOT FOUND (does not exist)** | newly real on Supabase |
| `postgres` (superuser, login) | exists | `postgres` ✓ |

Because `service_role` never existed, **no grant on InsForge was ever written for it**: the dormant `DO $do$ IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') …` blocks in the migration history never executed. So on Supabase, `service_role` privileges must be authored deliberately. Recommendation (decision pending, §12): grant `service_role` what the app's privileged helper actually needs today — `getAdminClient()`/`getServerClient()` pass `INSFORGE_API_KEY` as `anonKey`, i.e. the app currently authenticates as the key-bearing role, not a nonexistent service role.

### 7.4 Two verified permission findings to carry into the plan

1. **`storage_egress_logs` is anonymously writable.** Policy `Service role insert egress logs` is `FOR INSERT TO public WITH CHECK (true)` — no `auth.uid()`, no `is_admin()` — and `anon` additionally holds the table-level `INSERT` grant. The policy name assumes a `service_role` that does not exist on this project. Since `log_storage_egress()` also accumulates `used_bytes` into `storage_quota_alerts`, anonymous callers can inflate quota accounting. On Supabase `service_role` **does** exist, so this policy can finally mean what its name says: restrict it to `TO service_role`. ⚠ Changing it is a behaviour change → listed in §12 as a decision, not applied here.
2. **`anon` holds `INSERT/UPDATE/DELETE` on 17 tables** (`12-grants-tables.json`), including `orders`, `licenses`, `profiles`, `site_settings`, `product_download_sources`, `storage_egress_logs`. Only RLS limits them. Porting verbatim reproduces this exactly; tightening is optional and separate.

### 7.5 Grant migration detail

`28-grants-nonowner.sql` (141 statements = 68 anon + 73 authenticated table privileges) covers §7.4(2). Function EXECUTE grants must be applied from `13-grants-functions.json` — `authenticated` ×12 (§5 table), `anon` ×3 (`activate_license_machine`, `get_product_download_sources_public`, `is_admin`) — plus the hardening line from `migrations/20261016091958_initial-schema.sql:28`: `REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;`. Do not rely on Supabase's default privileges; verify them on the target (§12, NOT ACCESSIBLE).

---

## 8. Application code change map

Verified blast radius: **52 files / 190 lines** contain `.database`; `insforge` appears **192 times**; only **2 files** import `@insforge/sdk`.

| # | Change | Exact current reference | Target |
|---|---|---|---|
| A1 | Drop `.database` namespace | `client.database.from(...)` / `.database.rpc(...)` — 52 files / 190 lines | `client.from(...)` / `client.rpc(...)` |
| A2 | Client factory | `lib/insforge.ts:16-19`, `lib/insforge-server.ts:23-26, 39-44, 68-71` | `@supabase/supabase-js`; `@supabase/ssr` where cookies are wanted |
| A3 | `accessToken`/`isServerMode` options | `lib/insforge-server.ts:42-43` | `createClient(url, key, { global: { headers: { Authorization: \`Bearer ${token}\` } } })` |
| A4 | `auth.getCurrentUser()` | `lib/auth-context.tsx:117`, `lib/insforge-server.ts:94`, `app/api/admin/download/[productId]/route.ts:35` | `auth.getUser()` / `auth.getSession()` |
| A5 | Password reset 3-call chain | `auth-context.tsx:317` `sendResetPasswordEmail`, `:367` `exchangeResetPasswordToken`, `:380` `resetPassword({newPassword, otp: token})` | `resetPasswordForEmail()` → `exchangeCodeForSession()` → `updatePassword()`; the "exchange OTP for token" step has no Supabase analogue → flow re-architecture |
| A6 | Email verification | `auth-context.tsx:244` `verifyEmail`, `:282` `resendVerificationEmail` | `verifyOTP({type:'email'})`, `resend({type:'signup'})` |
| A7 | Session / OAuth | `auth-context.tsx:501` `refreshSession`, `:407` `signInWithOAuth`, `:146` `signInWithPassword`, `:194` `signUp`, `:419` `signOut` | names exist in supabase-js; argument shapes differ (`{ provider, options }`) → per-site review |
| A8 | Env vars | `NEXT_PUBLIC_INSFORGE_URL` (5), `NEXT_PUBLIC_INSFORGE_ANON_KEY` (2), `INSFORGE_API_KEY` (2) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| A9 | Image host allow-list | `next.config.mjs:8` `hostname: '*.insforge.app'` | add `*.supabase.co` |
| A10 | Dead cookie fallback | `lib/insforge-server.ts:84` reads `insforge_access_token`; nothing writes it; **0 middleware files**, **0 `"use server"`** | delete rather than translate |
| A11 | Storage API | `.storage.from(b).upload/remove/getPublicUrl/createSignedUrl`, `data.signedUrl` (`resolve.ts:149`, `branding/route.ts:134-148`, `download/[productId]/route.ts:81-86`) | **no change needed** — signatures match |
| A12 | Bucket constant | `resolve.ts:20` `DEFAULT_INSFORGE_BUCKET = "software-packages"` | keep the bucket **name** (keys in DB reference it); rename the constant only |
| A13 | Provider enum label | `resolve.ts:145` `case "insforge_storage"`; `providers.ts` 8-provider CATALOG | depends on §4.1 decision |
| A14 | Egress pseudo-bucket | `resolve.ts:276` writes `bucket = \`external:${provider}\`` | must not collide with real Supabase bucket names |
| A15 | Edge functions | `functions/{activate-license,generate-download-url,review-manual-payment}.ts` — `npm:@insforge/sdk@^0.1.0`, `Deno.env.get("INSFORGE_SERVICE_ROLE_KEY")` | **0 call sites** in `apps/web`; InsForge reports `functions: []` → port, retire, or wire (§12) |
| A16 | Admin UUID duplication | 3 code sites (§5.2) | keep in sync with DB functions; do not rotate |
| A17 | Test harness | `tests/schema-security-test.sql` — inserts `profiles` with `gen_random_uuid()` though `profiles.id` FKs `auth.users(id)`; declares `v_order2_id` (L20), uses `v_order_2_id` (L130) | repair before it can validate anything |

---

## 9. Auth migration plan

### 9.1 Verified starting state

`auth.users` columns (`15-auth-schema.json`, all 10): `id uuid, email text, password text, email_verified boolean, created_at timestamptz, updated_at timestamptz, profile jsonb, metadata jsonb, is_project_admin boolean, is_anonymous boolean`.
Aggregates (`16-auth-user-aggregates.json`): **11** users, 11 verified, 0 unverified, **5 NULL password**, 0 empty password, 0 anonymous, 0 project admins.
`public.profiles` roles (`18-profile-role-distribution.json`): customer 6, vendor 4, admin 1.
Auth config (`00-metadata.json`): OAuth providers `github`, `google`; `requireEmailVerification: true`; `verifyEmailMethod: "code"`; `resetPasswordMethod: "code"`; `passwordMinLength: 6`; no complexity rules; `disableSignup: false`; `allowedRedirectUrls: []`; **`smtpConfig.enabled: false`** with empty host/sender.
Missing outright: `auth.identities`, `auth.sessions`, `auth.refresh_tokens`.

### 9.2 Schema translation table

| InsForge | Supabase / GoTrue | Action |
|---|---|---|
| `password` | `encrypted_password` | 6 accounts have a value, 5 NULL — **hash text itself was never exported** |
| `email_verified` (boolean) | `email_confirmed_at` (timestamptz) | set to `created_at`/`updated_at` for the 11 verified rows |
| `profile` / `metadata` (jsonb) | `raw_user_meta_data` | `handle_new_user()` rewrite (§9.4) |
| `is_project_admin` | — (0 true) | drop |
| `is_anonymous` | — (0 true) | drop |
| — | `aud`, `role`, `instance_id` | GoTrue defaults |

### 9.3 User creation strategy (no OAuth inference)

1. **6 password accounts** — if the bcrypt hashes can be exported under a separate, explicit approval, create GoTrue rows preserving them so passwords keep working. Otherwise: create accounts unconfirmed-with-identity and force a reset. Marked UNRESOLVED because reading/exporting those values is out of scope for every phase so far.
2. **5 NULL-password accounts** — remain **UNRESOLVED**. Their provider is unrecoverable from the export: `auth.identities` does not exist, `profile->>'provider'` is `(none)` for all 11 (`17-auth-provider-distribution.json`), and the only jsonb keys present anywhere are `name` and `avatar_url` (`19-auth-jsonb-key-names.json`). **No provider is guessed.** Options for the owner: (a) create `auth.identities` optimistically per provider, (b) provision without an identity and let OAuth linking attach on first login, (c) grant a one-column exception to read the provider field.
3. **`profiles`** must be loaded **after** users, and the `on_auth_user_created` trigger should be created **after** the bulk user+profile load, otherwise it races the backfill and produces `ON CONFLICT (id) DO NOTHING` no-ops or orphan users.
4. Because the trigger is `AFTER INSERT`, verify afterwards that `count(profiles) = count(auth.users)` (11 = 11 expected).

### 9.4 `handle_new_user()` rewrite

```sql
-- PROPOSED. Only the metadata source changes; role stays hard-coded to 'customer'.
COALESCE(NEW.raw_user_meta_data->>'full_name',
         NEW.raw_user_meta_data->>'name', '')
```
Keeps the verified security property in the original comment: *"Role is hardcoded to customer; metadata cannot escalate privileges."*

### 9.5 Email and redirect configuration

`requireEmailVerification: true` with SMTP disabled means InsForge sent through a platform path. The Supabase project needs its own SMTP and templates for verification + reset, and its own rate limits apply on the Free plan. `allowedRedirectUrls: []` live today — Supabase requires explicit redirect URLs for both flows. **Configuration item, not a code translation.**

---

## 10. Storage migration plan

Verified from `21-storage-buckets.json`, `23-storage-objects-manifest.json`, `20-storage-schema.json`, `00-metadata.json` — **no object bytes downloaded**.

| Bucket | Public | Objects | Total | Prefix distribution |
|---|---|---|---|---|
| `public-assets` | **true** | 77 | 33,689 KB | `avatars/` 33, `thumbnails/` 31, `branding/` 6, `covers/` 4, `videos/` 2, `animations/` 1 |
| `software-packages` | **false** | 5 | 6,564 KB | `releases/` 5 |

Total 82 objects ≈ 39.3 MB (matches platform storage size). MIME: webp 28, png 21, jpeg 15, `application/octet-stream` 8, `application/x-zip-compressed` 4, **empty 3**, mp4 2, webm 1. Largest: 5,244 KB `software-packages/releases/bijoy52-1796889740531.zip`.

Plan:
1. Create both buckets with identical **names** and public flags. Names are load-bearing: `resolve.ts:20` defaults to `software-packages`, and `software_releases.storage_path` / `product_download_sources.config->>'path'` store key paths, not URLs.
2. Copy bytes S3-to-S3 (InsForge Storage exposes an S3-compatible endpoint; `storage.s3_access_keys` exists per `20-storage-schema.json` but was never read, and its use requires a separate authorization) to avoid re-encoding videos/zips.
3. Preserve keys byte-for-byte; keep `content-type` from the manifest, and explicitly set it for the 3 objects with empty MIME.
4. Do **not** attempt to migrate `storage.objects` / `storage.buckets` rows — the schemas differ (no `bucket_id`, no `buckets.id` on InsForge), so Supabase regenerates its own metadata.
5. **UNRESOLVED:** the 3 zero-byte test objects (`thumbnails/beeejoy-test-software-…png`, `thumbnails/full-flow-test.png`, `releases/beeejoy-test-software-v1.0.0.zip`) — migrate or exclude.
6. Recreate bucket-level RLS / policies on Supabase storage for `software-packages` (private, signed URL at 60 s from `resolve.ts:149`, 300 s from `download/[productId]/route.ts:83`) — NOT ACCESSIBLE: InsForge bucket policy internals were not exported beyond the `public` flag.
7. Free-plan storage cap and per-file limits must be confirmed on the target.

---

## 11. Object parity checklist (what "complete" means)

| Class | Live | Mapped here | Gap |
|---|---|---|---|
| Tables | 20 | 20 (§2) | — |
| Columns | 215 | 215 | 2 need GENERATED rewrite |
| Constraints | 103 | 103 | 42 CHECK absent from `25` → `04` |
| Indexes | 80 | 80 | — |
| Sequences | 2 | 2 | both need `SETVAL` |
| Views | 2 | 2 | `;;` fix |
| App functions | 21 | 21 (§5) | 2 need rewrite/redesign |
| Portable triggers | 8 | 8 (§6.1) | 4 excluded |
| RLS policies | 46 | 46 (§7.1) | 1 candidate change pending decision |
| Enums | 2 | 2 (§4.1) | live label set NOT ACCESSIBLE |
| Buckets / objects | 2 / 82 | 2 / 82 (§10) | 3 objects undecided |
| Users / profiles | 11 / 11 | plan only | 5 UNRESOLVED |

---

## 12. Known blockers

| ID | Type | Statement |
|---|---|---|
| B-1 | **UNRESOLVED** | 5 NULL-password accounts: OAuth provider unrecoverable from the export; no provider inferred. Requires owner decision before the auth step. |
| B-2 | **NOT ACCESSIBLE** | Password hash values were never exported (out of scope for all phases). Password preservation strategy cannot be settled without them. |
| B-3 | **NOT ACCESSIBLE** | InsForge `auth.uid()` definition (in `auth`, not exported). 24 policies + 14 function lines depend on it → must be behaviour-tested, not assumed equal (§7.2). |
| B-4 | **NOT ACCESSIBLE** | Live enum label sets; `system.update_updated_at()`; Supabase storage defaults; whether Supabase accepts the 10 `auth.users` FKs, the `auth.users` trigger, and the current function-privilege model. |
| B-5 | **DECISION** | `enforce_profile_update_guard()` §5.3 redesign changes the trusted-session rule; owner must accept fail-closed semantics. |
| B-6 | **DECISION** | `storage_egress_logs` "Service role insert" policy: keep `TO public WITH CHECK (true)` for parity, or bind to `service_role` as named. |
| B-7 | **DECISION** | `download_provider` label `'insforge_storage'` and `resolve.ts` case handling (§4.1). |
| B-8 | **DECISION** | Whether to keep the single-admin restriction or generalise (would change `is_admin`, the 3 code sites, and the guard). |
| B-9 | **UNRESOLVED** | 5 functions have EXECUTE grants but no call site (`is_vendor`, `get_product_download_sources_public/_admin`, `verify_manual_payment`, `activate_license_machine`); `is_vendor` is also unused by every policy; `verify_manual_payment` appears only in a comment at `app/api/checkout/manual/route.ts:27`. Intent not inferred. |
| B-10 | **UNRESOLVED** | 3 git-tracked Deno edge functions with 0 call sites and `functions: []` on the platform. |
| B-11 | **BLOCKER** | SMTP disabled while email verification is required; reset/verify flows need configured delivery + redirect URLs (§9.5). |
| B-12 | **BLOCKER** | `tests/schema-security-test.sql` cannot pass as written (FK-less `profiles` inserts; `v_order2_id` typo) → no verification harness until repaired. |
| B-13 | **NOTE** | `migrations/20261216120000_add-download-click-analytics.sql` is shown by `git status` as **untracked (`??`)** yet appears in `01-migrations-applied.json` as applied — an applied change with no tracked definition. The working tree is also heavily dirty (§15): anything reconstructed from git alone would lose both this migration and the state of the 8 modified files. |
| B-14 | **NOTE** | `migrations/` diverges from live in 2 security functions; any plan built by replaying it produces a weaker admin model (§5.2, §5.3). |

---

## 13. Ordered migration sequence

Ordering is forced by three dependencies found in this phase: enums → `product_download_sources`; `analytics_dhaka_day()` → the 2 generated columns; `handle_new_user()` + `auth.users` → `on_auth_user_created`.

1. Close decisions **B-1, B-5, B-6, B-7, B-8** (and B-9/B-10 scope).
2. Provision Supabase; enable `pgcrypto` (required by `verify_manual_payment`, `gen_random_uuid` defaults) and `vector`; confirm the migration role can hold `REFERENCES` on `auth.users` and create a trigger on it.
3. **Live enum labels verification query against InsForge `pg_enum`** (replaces the migration-derived assumption in §4.1), then `CREATE TYPE download_provider`, `download_source_status`.
4. Create `analytics_dhaka_day()` — **before** any table.
5. Create the 20 tables in §2.1 order, writing `click_date`/`view_date` as `GENERATED ALWAYS AS (…) STORED` (§3) instead of the export's plain columns.
6. Apply all **103 constraints** from `04-constraints.json`, explicitly including the 42 CHECK constraints absent from `25`.
7. Apply the 43 explicit indexes from `05-indexes.json`/`25`, including the partial uniques on `membership_payments`.
8. Create the remaining **20 app functions** from `26-app-functions.sql`: `is_admin()` verbatim (§5.2), `enforce_profile_update_guard()` per the approved §5.3 design, `handle_new_user()` per §9.4.
9. Create the 2 views from `29-views.sql` after stripping `;;`.
10. `ENABLE ROW LEVEL SECURITY` on all 20 tables (no FORCE), apply **46 policies** from `27-policies.sql`, with B-6 resolved.
11. Apply grants from `28-grants-nonowner.sql` + the function EXECUTE map (`authenticated` ×12, `anon` ×3) + `REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC`; map `project_admin` → `service_role` deliberately rather than 1:1.
12. Create the **8 portable triggers** only (`30-app-triggers.sql` lines 5–12), with `on_auth_user_created` created **last**, after the user/profile backfill.
13. **Users**: create GoTrue accounts (B-1 path), then load `public.profiles` (11 rows) and verify 11 = 11.
14. **Data**: load the 12 populated tables in §2.1 order — 660 rows; exclude the 2 generated columns from inserts.
15. `setval('analytics_download_clicks_id_seq', 12)`, `setval('analytics_page_views_id_seq', 717)` — the live values, **not** `max(id)`.
16. **Storage**: create buckets, copy 82 objects preserving keys, set MIME for the 3 empty ones (B-5 of §10.5).
17. **Application**: A1–A17; add `@supabase/supabase-js` (+ `@supabase/ssr`), remove `.database` across 52 files, rework A4–A7, set A8 env vars, update `next.config.mjs`.
18. Configure SMTP + templates + redirect URLs (B-11); repair the test harness (B-12) and run it.
19. Execute the §14 verification checklist; only then cut traffic over, keeping InsForge read-only for rollback.

---

## 14. Pre-execution verification checklist

**Schema parity (target vs `supabase/audit/`)**
- [ ] `count(pg_tables where schemaname='public')` = **20** — vs `02-tables.json`
- [ ] `count(information_schema.columns)` = **215** on tables — vs `03-columns.json`
- [ ] Constraints = **103** (28 FK / 20 PK / 42 CHECK / 13 UNIQUE) — vs `04-constraints.json`; specifically spot-check `seller_withdrawals_amount_bdt_check` and `membership_payments_status_check` exist
- [ ] Index rows = **80** — vs `05-indexes.json`
- [ ] `SELECT attgenerated` for `analytics_page_views.view_date` and `analytics_download_clicks.click_date` = **`s`** (STORED) — proves §3 was applied and not flattened
- [ ] `count(pg_proc, public, non-extension)` = **21**; `is_admin()` body still contains `e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d` — vs `08-functions-app.json`
- [ ] Triggers on `public`+`auth` = **8** (+ Supabase's own); `on_auth_user_created` is **AFTER INSERT**; the 4 platform triggers are absent
- [ ] Policies = **46**; RLS enabled = 20; `FORCES RLS` = 0; policies calling `auth.uid()` = **24**, `is_admin()` = **34** — vs `11-policies.json`
- [ ] Views = 2; enums = 2 with the verified label sets; sequences `last_value` = 12 / 717
- [ ] Both buckets exist with correct public flags; object count **82**; per-bucket bytes 33,689 KB / 6,564 KB

**Behavioural**
- [ ] `auth.uid()` returns NULL for `anon`, the user uuid for `authenticated`, NULL for `service_role` (§7.2)
- [ ] Login works for a password account; the reset flow completes end-to-end through the A5 rewrite; verification codes deliver (B-11)
- [ ] `profiles.role` cannot be changed to `'admin'` by: the admin themselves, any other authenticated user, an `anon` request, or a `service_role` call — and a request with role `authenticated` but no `sub` is **rejected**, not honoured (§5.3)
- [ ] The 4 money RPCs still work through their routes: `approve_membership_payment`, `reject_membership_payment` (`admin/membership-payments/route.ts:88-89`), `request_seller_withdrawal` (`seller/withdrawals/route.ts:156`), `admin_update_seller_withdrawal` (`admin/withdrawals/route.ts:136`)
- [ ] `log_storage_egress` writes `storage_egress_logs` + updates `storage_quota_alerts`; the `pg_notify('storage_quota_alert')` channel has a listener or is intentionally dropped
- [ ] `analytics_report` matches the pre-migration output for the same date range
- [ ] Download resolution: `getPublicUrl` for `public-assets`, `createSignedUrl` for `software-packages`, and the `external:<provider>` pseudo-bucket paths (`resolve.ts:276`) all still resolve
- [ ] `next/image` loads images from the new host (A9)
- [ ] Row counts per table match `00-metadata.json` (378 / 211 / 11 / 11 / 11 / 8 / 7 / 6 / 10 / 5 / 1 / 1); the 8 empty tables are empty
- [ ] `tests/schema-security-test.sql` runs to completion after B-12 repair

## 15. Verified working-tree baseline

Recorded at the end of Phase 2.5 so any later phase can prove it did not disturb these changes. Measured with `git status --porcelain` from the repo root:

| State | Count |
|---|---|
| Modified, unstaged (` M`) | **8** |
| Staged | 0 |
| Deleted, unstaged (` D`) | **5,929** |
| Untracked (`??`) | **10** |
| **Total entries** | **5,947** |
| HEAD | `e204a90` (Fri Dec 11 18:57:11 2026 +0600) — unchanged |
| Branch | `up4ever-staging`, 0 commits ahead of `origin/up4ever-staging` |

The 8 modified files: `.gitignore`, `apps/web/app/api/download/[slug]/route.ts`, `apps/web/app/page.tsx`, `apps/web/app/products/[slug]/page.tsx`, `apps/web/app/seller/[username]/page.tsx`, `apps/web/components/WebsiteAnalyticsPanel.tsx`, `apps/web/lib/analytics.ts`, `apps/web/package.json`.

The 10 untracked paths: `apps/web/lib/download/click-tracking.ts`, `apps/web/tests/download-click-tracking.test.mjs`, `migrations/20261216120000_add-download-click-analytics.sql`, `supabase/` (all audit output), plus 6 media/markdown files at the repo root and `beesoft-video/`.

The 5,929 deletions are concentrated in `apps/web/qa-assets/` (4,717 — including a checked-in browser profile under `qa-assets/edgeprofile/`), other `apps/web` paths (1,203), `apps/web/scripts/` (5, the `cdp-*.mjs` helpers), `tmp-hero-assets/` (3), `tmp-hero-verify/` (1).

**Correction to Phases 1–2:** earlier reports described the working tree as carrying “7 modified files” under `apps/web`. That was wrong on two counts — the true count is **8 including `.gitignore`**, and it ignored ~5.9k pending deletions. This phase **verified but did not cause** any of it: every write in Phases 1.5–2.5 landed inside `supabase/audit/`, which is why `?? supabase/` is the only audit-visible entry.

---

**Phase 2.5 complete. Stopping here.** This document is the only artifact created. No migration `.sql` file was written, neither database was contacted, no application code, environment variable, or existing migration was modified, no working-tree change was touched or discarded, and nothing was committed, pushed, merged, or deployed.
