# Unresolved Items — Supabase Migration SQL Package

Companion to `PHASE-3-PREPARATION-REPORT.md`. **Nothing here was silently omitted from the SQL package**; each item below is either quarantined into a deferred file, commented out inside a base file, or flagged in a file header.

> **Phase 3.2 (finding F-1).** The deferred files `9001`–`9004` no longer live in this folder. They were moved to `../deferred/`, because the Supabase CLI applies *every* `.sql` file found in `supabase/migrations/` and offers no ignore mechanism — keeping them here meant `supabase db push` would have executed the Auth trigger creation. Refer to them by their new path.

> **Phase 3.3.1 (audit finding D-3).** New item **U-1b** records that base migration `0004` creates 10 foreign keys referencing `auth.users(id)` and that `auth.uid()` is called 35 times in executable position across `0003`/`0005`/`0008`. Two `README` sentences that implied the base sequence never contacts `auth` were corrected. Nothing was re-measured as verified: the dependency is **OPEN**.

Legend: **BLOCKER** = must be decided before applying · **RUNTIME VERIFY** = apply, then prove behaviour · **NOT ACCESSIBLE** = the export could not answer it.

> **Phase 3.4.1 (independent review).** New item **U-15** records a privilege-escalation path found in `0009` §9.1: both
> `public_*` views held `INSERT`/`UPDATE`/`DELETE` for `anon` and `authenticated`, and because a plain view writes its base
> tables **as the view owner** with no `FORCE ROW LEVEL SECURITY` anywhere in the package, `0008`'s `vendors` policies would
> not have constrained those writes. A `REVOKE` was added (`0009` §9.1b, normalisation **N14**). The fix is applied in the
> SQL text only — **no migration has been run**, so the denial itself is still **RUNTIME VERIFY**.

> **Phase 3.4.2 (independent permission audit).** Two new items. **U-17**: a call-site census of every server-side client
> factory shows the app authenticates as `service_role` on all admin/seller/ingest paths, while `0009` granted that role
> **nothing** — `BYPASSRLS` is not an object privilege, so post-migration those paths would fail `42501`. Minimal grants
> were derived from measured call sites (`0009` §9.6–§9.8, normalisation **N16**). **U-16**: the target's public-schema
> default ACL hands `MAINTAIN`, `REFERENCES`, `TRIGGER` and `TRUNCATE` to `anon`/`authenticated` on every table the
> migration role creates, and §9.1 can only add — so those four bits were removed for future tables at the head of `0001`
> (**before** `0003` creates anything) and for the 20 existing tables in `0009` §9.9 (normalisation **N15**). `U-5` is
> revised: its `service_role` half is now answered. Both fixes exist **in the SQL text only** — nothing was applied, so
> every effect listed here is **RUNTIME VERIFY**.

> **Phase 3.4.3 (package re-verification, no SQL change).** Whole-package re-measurements are in
> `../audit/PHASE-3.4.3-PACKAGE-VERIFICATION-REPORT.md`. Two register/documentation corrections came out of it:
> **U-2** is moved from `BLOCKER` to `RESOLVED` (Phase 3.4 §3 had already closed it against live `pg_enum` but this file
> was never updated), and `README.md` normalisation **N1** said `0001` holds six statements — it holds **five**
> (1 ADP + 2 extensions + 2 types). No executable statement was changed anywhere in the package in this phase.

---

## U-1. `auth.uid()` compatibility — NOT ACCESSIBLE / BLOCKER

**What is unknown.** InsForge's `auth.uid()` lives in the `auth` schema. Phase 1.5 exported only `public` functions (`08-functions.json`), so its implementation was never captured. Supabase's `auth.uid()` reads `request.jwt.claims ->> 'sub'` and casts to uuid. Whether the two are equivalent is **unproven**.

**What depends on it.**

| Dependent | Count | Where |
|---|---|---|
| RLS policies calling `auth.uid()` | **22 of the 45 emitted** | `0008_rls_policies.sql` |
| App functions calling `auth.uid()` | **10 functions** | `0003` §3.2 (`is_admin`, `is_vendor`), `0005` (8 functions) |
| The redesigned guard's context classification | 1 | `0005` step 0–6 |

The 22/10 figures were counted at **statement/function** level in Phase 3.2. The earlier "24 of 46" came from a line-level grep, which double-counted two multi-line policies and included the quarantined 46th policy that is not emitted. (The 35 `auth.uid()` *occurrences* quoted elsewhere are a different unit: 24 of them sit inside those 22 policies, because 12 policies also call `is_admin()`/`is_vendor()` and 2 call it twice — `USING` and `WITH CHECK`.)

**Scope note (Phase 3.3.1).** "22 policies" is the *direct*-call figure and understates the exposure. Parsing
all 45 emitted `CREATE POLICY` statements: **41 of 45** evaluate `auth.uid()` either directly or through
`is_admin()` / `is_vendor()`, which call it themselves. Only 4 do not — and all 4 are public `SELECT`
policies (`USING (true)` or a non-identity predicate). A broken `auth.uid()` therefore affects 41 policies,
not 22. The 4 unaffected ones are the reason a failure can look partial rather than total.

**Related but distinct.** The base sequence also depends on the `auth` **schema** itself, through 10
foreign keys into `auth.users`. That is not an `auth.uid()` semantics question, so it is tracked separately
as **U-1b** below. `0004_constraints_and_indexes.sql` L103-109 tags its own FK block "(U-1)"; read that
tag as "U-1 / U-1b".

**How it was handled.** The policies are emitted verbatim rather than withheld — withholding all 22 would leave every table unreadable. `0008` carries a header warning, and `../deferred/9003_verify_auth_uid.sql` provides read-only probes. **Read its header before running it (Phase 3.2, finding F-6):** the `anon` / `authenticated` behaviour it is meant to prove can only be observed by issuing real HTTP requests through PostgREST with the corresponding API key. Running the file as the migration role proves nothing — that role is owner-like (effectively bypasses RLS), never has `request.jwt.claims` set, and `SET ROLE anon` does not mint a JWT. The SQL-side checks in that file are kept for the `service_role` case; the anon/authenticated checks are written as commented HTTP instructions.

**Failure mode if skipped.** Mismatch makes `auth.uid() = x` evaluate to NULL → policies return no rows → users see empty data (fail-closed, visible). The dangerous inverse — `auth.uid()` returning someone else's id — has not been observed but is untested.

---

## U-1b. Base-sequence foreign keys into `auth.users` — RUNTIME VERIFY (OPEN)

*Added in Phase 3.3.1 from `../audit/PHASE-3.3-FINAL-AUDIT.md` finding D-3. This was previously disclosed
only inline in `0004` L103-109 and in neither README, which instead claimed the base sequence had no
`auth` contact. Both claims were corrected.*

**What is not in doubt.** `0004` emits **10** `FOREIGN KEY (…) REFERENCES auth.users(id)` constraints, and
they are faithful to the source project: all 10 are among the 103/103 constraints whose definition text
matched `04-constraints.json` byte-for-byte in the Phase 3.3 audit. Nothing here is invented, and no FK was
removed, retargeted to `public.profiles`, or relaxed — that would be a design change, not a repair.

| `0004` line | Table.column | Constraint | ON DELETE |
|---|---|---|---|
| L112 | `free_download_controls.paused_by` | `free_download_controls_paused_by_fkey` | SET NULL |
| L114 | `licenses.customer_id` | `licenses_customer_id_fkey` | RESTRICT |
| L118 | `manual_payment_submissions.reviewed_by` | `manual_payment_submissions_reviewed_by_fkey` | SET NULL |
| L119 | `membership_payments.reviewed_by` | `membership_payments_reviewed_by_fkey` | NO ACTION (default) |
| L120 | `membership_payments.user_id` | `membership_payments_user_id_fkey` | RESTRICT |
| L126 | `orders.customer_id` | `orders_customer_id_fkey` | RESTRICT |
| L130 | `profiles.id` | `profiles_id_fkey` | **CASCADE** |
| L131 | `seller_withdrawals.processed_by` | `seller_withdrawals_processed_by_fkey` | SET NULL |
| L135 | `storage_egress_logs.downloaded_by` | `storage_egress_logs_downloaded_by_fkey` | SET NULL |
| L137 | `vendors.user_id` | `vendors_user_id_fkey` | RESTRICT |

**What is unknown** — four target-platform facts that no static analysis can settle:

1. **Existence.** `auth.users` must exist when step 4 runs. True on a standard Supabase project; assumed,
   not proven, for the actual target.
2. **Uniqueness.** PostgreSQL requires a PRIMARY KEY or UNIQUE constraint on the referenced column. Supabase's
   `auth.users.id` is expected to satisfy this, but the export covers `public` only, so it was never observed.
3. **Privilege.** Whether a customer-owned migration role may hold a foreign key *into* `auth` on Supabase.
   This is the same class of unknown as U-6 (a trigger on `auth.users`) and is **NOT ACCESSIBLE** from any
   artifact taken so far.
4. **Durability.** Whether a future Supabase Auth schema change could drop or invalidate these constraints,
   and whether Supabase's own tooling tolerates customer FKs on `auth`.

**Behavioural consequence.** `profiles_id_fkey` is `ON DELETE CASCADE`, so deleting a GoTrue user deletes
their `public.profiles` row. That was live InsForge behaviour and is reproduced deliberately, but on Supabase
it now interacts with platform-driven user deletion and with `9001`'s `handle_new_user()` insert path. The
other 9 are SET NULL / RESTRICT / NO ACTION and cannot cascade a deletion into `public`.

**Recovery note (operationally important).** `ALTER TABLE … ADD CONSTRAINT` has no `IF NOT EXISTS` form, so
`0004` is **not replay-safe**. If it aborts part-way — the most likely cause being item 3 above — re-running
the whole file fails immediately on the first constraint that already landed. Apply step 4 statement by
statement (as `../deferred/README.md` already advises for the deferred files), and record which line aborted.

**Required action.** Before applying, run on the target (read-only): confirm `auth.users` exists, that `id`
has a unique/PK index, and that the applying role can reference it. Then apply `0004` and observe. After a
successful apply, assert the 10 constraints exist with the actions in the table above. **No runtime
compatibility is claimed here; this item stays OPEN until that evidence exists.**

**Failure mode if wrong.** Loud, not silent: step 4 aborts with `permission denied for table users` or
`there is no unique constraint matching given keys for referenced table "users"`. No partial data is
possible, because the package contains no DML outside function bodies.

---

## U-2. Enum label sets — RESOLVED (Phase 3.4, live `pg_enum`); one label-string decision still OPEN

**What was unknown.** `25-full-schema-export.sql` emits **zero** `CREATE TYPE` statements and `03-columns.json` carries no `udt_name`, so the live label sets of `download_provider` and `download_source_status` were never exported.

**What was done instead.** The labels in `0001` are copied verbatim from the tracked migration `migrations/20261209173000_download-sources.sql:8` and `:20` — repo evidence, not invention — with the caveat written into the file.

**Closed.** Status updated in Phase 3.4.3 (this entry had been left as `NOT ACCESSIBLE / BLOCKER` even though Phase 3.4
§3 executed the reconciliation and recommended the update in its §8.2). A live read-only `pg_enum` query against the
source project returned the label sets and their `enumsortorder`, and they match `0001` exactly: 8 labels for
`download_provider`, 3 for `download_source_status`, same order, none extra, none missing. Membership *and* ordering
matter — enum comparison uses `enumsortorder` — so no `ALTER TYPE … ADD VALUE … AFTER` sequencing is needed on the
target. Evidence: `PHASE-3.4-PRE-EXECUTION-REPORT.md` §3; re-confirmed statically in
`PHASE-3.4.3-PACKAGE-VERIFICATION-REPORT.md` §5 (the two `CREATE TYPE` statements are executable statements 4 and 5
of `0001`).

**Still open (not a blocker for applying `0001`).** The label `'insforge_storage'` is the **only** InsForge-referencing string that survives into an executable statement in this package (`0001`, and correspondingly `resolve.ts:145`). It was deliberately **not** renamed or removed — inventing a value change is out of scope. Options: keep as an alias for Supabase Storage / `ALTER TYPE … RENAME VALUE` / add a new label. `product_download_sources` has 0 rows, so any option is data-free.

---

## U-3. Extensions that were **not** ported

| Extension | Live schema/version | Status | Reason |
|---|---|---|---|
| `plpgsql` | pg_catalog 1.0 | omitted | language, preinstalled |
| `pg_stat_statements` | monitoring 1.10 | omitted | Supabase platform-managed |
| `pg_cron` | pg_catalog 1.6 | omitted | Supabase enables per-project via dashboard; `CREATE EXTENSION` as a migration role typically fails |
| `http` | public 1.7 | omitted | verified referenced by **0** app function/policy bodies; Supabase's equivalent is `pg_net` |
| `pgcrypto` | public 1.3 | **ported** | required by `verify_manual_payment` and `gen_random_uuid()` defaults |
| `vector` | public 0.7.4 | **ported** | parity; harmless if unused |

**Open question.** Whether any InsForge **platform** feature (not app code) depended on `http` or `pg_cron`. Unknown — the platform internals were never exported. If scheduled jobs existed on InsForge, they are invisible to this package and must be re-created on Supabase separately.

---

## U-4. Three Supabase-internal assumptions inside the security guard — RUNTIME VERIFY

`0005_app_functions.sql` → `enforce_profile_update_guard()`. The redesign replaces the live `auth.uid() IS NULL` test with explicit context classification, which depends on plumbing that **cannot be inspected from the exports**:

| ID | Assumption | If wrong | Guard must then be changed to |
|---|---|---|---|
| **A1** | PostgREST sets `request.jwt.claims` for **every** API request, including `service_role` | A `service_role` request looks like a direct session → `v_direct = true` → **the fail-open hole the redesign exists to close comes back** | Detect via `auth.role()` / `current_setting('request.jwt.claim.role')` instead, or deny admin writes whenever `application_name = 'postgrest'` |
| **A2** | A direct SQL session leaves `request.jwt.claims` **unset** | Legitimate maintenance sessions get refused → admin lockout | Widen `v_direct` (e.g. `pg_has_role(session_user, 'pg_write_server_files', 'MEMBER')` or an explicit allow-list role) |
| **A3** | The JWT key holding the role is exactly `role` | `v_jwt_role` is NULL for real requests → treated as direct session → same as A1 | Read the role from `auth.jwt() -> 'aud'`/`claims->'role'` fallback chain |

**Evidence for, and its limit.** `tests/schema-security-test.sql` drives policies with `set_config('request.jwt.claim.sub', …)`, which shows the repo already assumes this GUC convention — but that file has never been run against the Supabase project, so it corroborates the **convention**, not A1–A3. All three are marked inline in the function body.

**Deliberate behaviour changes vs live (owner approval implied by the Phase 2.5 brief, restated here so it is not missed):**

1. `auth.uid() IS NULL` from a client role now **raises** instead of being trusted.
2. `service_role` can no longer modify the admin profile or any `role` value.
3. A direct session can no longer promote a second admin (live code allowed it).
4. Non-admins are pinned to `OLD.role` even when `is_admin()` is somehow true for the actor path — step 6.

---

## U-5. Sequence privileges — NOT ACCESSIBLE (service_role half now answered, U-17)

Sequence ACLs were never exported: `12-grants-tables.json` covers tables/views only and there is no `role_usage_grants` dump. Both analytics tables default `id` from a sequence, so a missing `USAGE` will make INSERTs fail as `anon`/`authenticated`.

**Handling.** `0009_grants.sql` §9.2 contains the two candidate `GRANT USAGE, SELECT ON SEQUENCE …` statements **commented out**, with an instruction to confirm on the target and enable only if needed. Nothing was invented as applied.

**Revised in Phase 3.4.2.** The `service_role` half of this item is closed *as a design decision, not as a target measurement*: `0009` §9.7 grants `USAGE` on both sequences to `service_role`, because the census shows the only `INSERT` paths into `analytics_download_clicks` / `analytics_page_views` run on `getServerClient()` (`apps/web/app/api/analytics/track/route.ts` L153-L155). `USAGE` alone is sufficient for `nextval()`; `SELECT`/`UPDATE` are not needed and were not granted. `analytics_visitors` has **no** sequence (its `id` is not sequence-defaulted), so §9.7 is 2 statements, not 3. The **`anon`/`authenticated` half stays open** — neither role inserts into those tables anywhere in the app, so §9.2's candidates remain commented; if a future client does, the target must be probed first.

---

## U-6. Auth trigger compatibility — BLOCKER / deferred

`on_auth_user_created` is `AFTER INSERT ON auth.users` (`30-app-triggers.sql:5`). Two unknowns:

1. **Privilege.** Whether Supabase permits a customer-owned migration role to create a trigger on `auth.users`, and whether platform upgrades later drop it. Unverifiable offline.
2. **Ordering.** Because it is AFTER INSERT, a failing `handle_new_user()` cannot prevent user creation. Running it during the backfill yields orphan users and `ON CONFLICT (id) DO NOTHING` no-ops. The client already tolerates a missing profile (`auth-context.tsx:100-110`), so orphans would be **quiet**.

**Handling.** Both `handle_new_user()` (rewritten for `raw_user_meta_data`) and the trigger are isolated in `../deferred/9001_deferred_auth_trigger.sql`, outside the base `0001`–`0009` sequence, with the apply-gate written into the header. Since Phase 3.2 the separation is **structural, not conventional**: the file sits in a different directory, so no Supabase CLI migration run can reach it. The `REVOKE` of its `PUBLIC` EXECUTE also moved there with it (finding F-2), and the trigger creation is preceded by `DROP TRIGGER IF EXISTS` so a re-run is idempotent (finding F-5). Post-condition to assert: `count(public.profiles) == count(auth.users) == 11`.

**Also unresolved.** `handle_new_user()` in live reads `NEW.profile->>'name'` and `NEW.metadata->>'name'`. The rewrite maps both onto `raw_user_meta_data`, but if user metadata was ever split across those two jsonb columns with different content, the merge order is a guess. `19-auth-jsonb-key-names.json` shows only `name` and `avatar_url` keys exist, which is consistent but not proof.

---

## U-7. The anonymous `storage_egress_logs` INSERT policy — BLOCKER / quarantined

**Verified live definition** (`11-policies.json`):

```
CREATE POLICY "Service role insert egress logs" ON public.storage_egress_logs
  FOR INSERT TO public WITH CHECK (true);
```

The name says *service role*; `14-roles.json` proves `service_role` **does not exist** on this project, so the policy is in fact `TO public` with no condition, and `12-grants-tables.json` gives `anon` the table-level `INSERT`. Result: **any anonymous visitor can insert arbitrary egress rows**, which `log_storage_egress()` accumulates into `storage_quota_alerts.used_bytes`.

**Handling.** Excluded from `0008_rls_policies.sql` (45 statements, not 46) and reproduced verbatim in `../deferred/9002_unresolved_policies.sql` (whole file commented) with three options (A `TO service_role`, B keep live, C `TO authenticated` + `auth.uid() IS NOT NULL`). Until one is chosen, `storage_egress_logs` has RLS enabled and **no** INSERT permission for any role — fail-closed. This will break egress logging on first download; that breakage is intentional and visible rather than silently permissive.

---

## U-8. Five NULL-password accounts — UNRESOLVED

`16-auth-user-aggregates.json`: 11 users, **5 with NULL password**, 0 empty, 0 anonymous. Their provider **cannot be determined**: `auth.identities` does not exist on InsForge, `profile->>'provider'` is `(none)` for all 11 rows (`17-auth-provider-distribution.json`), and the only jsonb keys present anywhere are `name` and `avatar_url` (`19-auth-jsonb-key-names.json`).

**No provider was inferred and no user row was read.** The package therefore contains **no user data at all** — it is schema + privileges only. Owner options (unchanged from Phase 2): create `auth.identities` optimistically per provider; provision without an identity and let OAuth linking attach on first login; or grant a one-column exception to read the provider field.

**Related NOT ACCESSIBLE item.** Password hash text was never exported in any phase, so "preserve existing passwords" is not yet an achievable instruction. The package contains **0** references to any password column (verified by static scan).

---

## U-9. `PUBLIC` retains EXECUTE on 12 app functions — security change applied

`13-grants-functions.json` shows `PUBLIC` holds `EXECUTE` on 12 of the 21 app functions, including every trigger guard and `get_product_download_sources_admin`. Under PostgREST, a PUBLIC grant makes the function an **anonymous-callable RPC**.

`0009_grants.sql` §9.4 emits `REVOKE ALL ON FUNCTION … FROM PUBLIC;` for **11** of those 12, followed by §9.3 re-granting the 15 explicit `anon`/`authenticated` EXECUTE privileges from the export. The 12th exposed function is `handle_new_user()`, which the base sequence no longer creates, so revoking on it in `0009` aborted the file with *"function public.handle_new_user() does not exist"* — a hidden `0009 → 9001` dependency (Phase 3.2, finding F-2). That `REVOKE` now sits immediately after the function definition in `../deferred/9001_deferred_auth_trigger.sql`, so the exposure is still closed but the base package is self-contained. Precedent exists in the tracked repo (`initial-schema.sql:28` already does this for `is_admin()`).

**Risk.** If any live code path currently reaches one of those functions *as a role that is not* `anon`/`authenticated`, it breaks. The app's server clients pass `INSFORGE_API_KEY` as `anonKey`, so they authenticate as the key-bearing role — which is `anon`-like, and is covered. Still: this is a **change**, not a copy, and it is listed so it is not mistaken for parity.

---

## U-10. Supabase default privileges may undo the hardening — RUNTIME VERIFY

Supabase commonly installs `ALTER DEFAULT PRIVILEGES` in schema `public` that grants `EXECUTE` on new functions to `anon`, `authenticated`, and `service_role`. If true on this project, every function created by `0002`, `0003` §3.2 or `0005` is **automatically** exposed as an RPC after the revokes in `0009` run in a later file — order matters, and the export cannot show Supabase's defaults. The same applies to `handle_new_user()` created by `../deferred/9001_deferred_auth_trigger.sql`, whose `REVOKE` runs in that file and therefore also lands after any default grant it receives.

**Action.** Run `SELECT * FROM pg_default_acl d JOIN pg_roles r ON r.oid=d.defaclrole WHERE d.defaclnamespace = 'public'::regnamespace;` on the target **before** applying the package. If default grants exist for `anon`/`authenticated`, either re-run §9.4 after function creation (current order does this) or adjust the default privileges.

---

## U-11. Functions with no call site — UNRESOLVED

Five functions hold `EXECUTE` grants but have **no `.rpc(` call site anywhere in the repo**: `is_vendor`, `get_product_download_sources_public`, `get_product_download_sources_admin`, `verify_manual_payment`, `activate_license_machine`. `verify_manual_payment` appears only inside a *comment* (`app/api/checkout/manual/route.ts:27`). `is_vendor` is additionally referenced by **0** of the 46 policies.

They are ported as-is because they exist live; **business intent was not guessed**. Two candidate explanations (called from the quarantined edge functions, or dead) are not distinguishable from the artifacts.

---

## U-12. Three dormant Deno edge functions — UNRESOLVED

`functions/activate-license.ts`, `generate-download-url.ts`, `review-manual-payment.ts` are git-tracked, import `npm:@insforge/sdk@^0.1.0`, read `Deno.env.get("INSFORGE_SERVICE_ROLE_KEY")` — a role `14-roles.json` proves does not exist — have **0 call sites** in `apps/web`, and `00-metadata.json` reports `"functions": []`.

Porting them to Supabase edge functions (Deno + `@supabase/supabase-js`) is mechanically easy, but doing so would deploy code that has never run. **Excluded from this package entirely** — no SQL here depends on them. Decide: port, retire, or wire up.

---

## U-13. Triggers excluded by design — 4 platform + 1 deferred

`30-app-triggers.sql` lines 1–4 target `auth.config`, `auth.custom_oauth_configs`, `auth.email_otps`, `auth.oauth_configs` and call `system.update_updated_at()`. None of those objects exist on Supabase. Excluded from `0007` (verified: 0 executable references). Supabase manages `updated_at` for its own auth tables.

---

## U-14. Things this package does **not** contain

Deliberately absent, so nobody assumes otherwise:

- **No data `INSERT`s and no user rows.** 660 rows across 12 tables must be loaded by a separate, approved export step.
- **No storage object transfer.** 82 objects / ~39.3 MB; the 3 zero-byte test objects remain undecided.
- **No Supabase storage bucket policies.** `21-storage-buckets.json` gives names + public flags only; bucket-level policy internals were never exported.
- **No `COMMENT ON` recovery** (0 in the export) and **no `FORCE ROW LEVEL SECURITY`** (0 live — correctly not added).
- **No email/SMTP or redirect-URL configuration.** Live `requireEmailVerification: true` with `smtpConfig.enabled: false`, and Supabase requires explicit redirect URLs for the reset/verify flows — the InsForge 3-call reset chain has **no direct Supabase analogue** and needs flow re-architecture, not translation.
- **No application code changes.** The `.database` → direct-client rewrite (52 files / 190 lines), auth method renames, env var renames, and `next.config.mjs` host change are mapped in blueprint §8 but untouched here.
- **No row-count reconciliation** for the known `vendors` (5 rows) vs vendor-role profiles (4) mismatch.

---

## U-15. Public view write access bypassed base-table RLS — security change applied, RUNTIME VERIFY

**Found by:** independent review after Phase 3.4, confirmed against the artifacts on disk before anything was changed.

**What was open.** `0009` §9.1 granted `anon` **and** `authenticated` `INSERT`, `UPDATE` and `DELETE` on
`public.public_vendors` and `public.public_software_releases` — **12 of the 141** §9.1 statements
(3 privileges × 2 views × 2 roles), faithful to `12-grants-tables.json` and to the live script
`28-grants-nonowner.sql` L58-L81.

**Why that is a bypass and not merely a wide grant.** A plain PostgreSQL view is a **security-definer** object for
DML: the base-table write is executed with the **view owner's** privileges, so `vendors`' policies are evaluated as that
owner. The package issues **0** `FORCE ROW LEVEL SECURITY` statements (U-14: none exist live either), and an owner is
exempt from RLS without it. Concretely:

| Object | Writeability | Exposure that existed |
|---|---|---|
| `public_vendors` (`0006` L35-L43) | single-table projection ⇒ **auto-updatable** | an `anon`-key caller could `UPDATE`/`DELETE` **any `status='active'` vendor row** (`store_name`, `slug`, `bio`, `cover_url`), defeating `0008` L125 *Admins manage all vendors* and L128 *Vendors update own store*, and could `INSERT` past the approval gate L126 (`user_id = auth.uid() AND status='pending' AND commission_rate = 15.00`) |
| `public_software_releases` (`0006` L19-L32) | contains a JOIN ⇒ **not** auto-updatable today | inert, but only by accident of the current definition: a later rewrite of the view would have armed the same grants silently |

**Correction applied** (`0009` §9.1b, placed after §9.1 so the resulting ACL is deterministic):

```sql
REVOKE INSERT, UPDATE, DELETE
ON public.public_vendors, public.public_software_releases
FROM anon, authenticated;
```

Net effect on the grant set: 141 privileges issued, **12 revoked** (3 privileges × 2 views × 2 roles), **129 in force**.
`SELECT` on both views is untouched (4 statements), and **direct DML on the base tables keeps its §9.1 grants** — that path
is RLS-bound, which is what the app relies on. No application call site breaks: `public_vendors` is used twice, both
`.select()` (`apps/web/app/page.tsx` L180, `apps/web/app/products/[slug]/page.tsx` L66), and `public_software_releases`
has **no** app call site; there is **0** write call site against either view.

**What is NOT claimed.**

1. **Denial is unproven.** No migration was applied in this phase (explicit constraint), so the revocation is verified only
   as SQL text and statement order. The probe below must be run on the target after `0001`–`0009`.
2. **`WITH CHECK OPTION` / `security_barrier` were not added.** Either would be a change to `0006`'s view definitions,
   i.e. beyond the minimal correction, and `security_barrier` additionally alters predicate evaluation order. The `REVOKE`
   closes the path on its own; the belt-and-braces option stays open as a decision.
3. **The live InsForge source still carries the exposure.** `28-grants-nonowner.sql` proves the grants exist there today.
   Remediating the running platform is a separate, explicitly unauthorised action — nothing was executed against it.
4. Base-table DML for `anon` on 15 real tables (§9.1) remains **grant-wide and RLS-only** by design; tightening it is
   blueprint §7.4 and is still not done here.

**Post-apply verification (read-only, run as the migration role):**

```sql
SELECT table_name, privilege_type, grantee
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN ('public_vendors','public_software_releases')
  AND grantee IN ('anon','authenticated')
ORDER BY table_name, grantee, privilege_type;   -- expect 4 rows, all SELECT

-- same answer, independent of information_schema's row-filtering quirks:
SELECT c.relname, has_table_privilege('anon', c.oid, 'SELECT') AS a_sel,
       has_table_privilege('anon', c.oid, 'INSERT') AS a_ins,
       has_table_privilege('anon', c.oid, 'UPDATE') AS a_upd,
       has_table_privilege('anon', c.oid, 'DELETE') AS a_del,
       has_table_privilege('authenticated', c.oid, 'SELECT') AS au_sel,
       has_table_privilege('authenticated', c.oid, 'UPDATE') AS au_upd
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN ('public_vendors','public_software_releases');
-- expect: a_sel/au_sel = true, every ins/upd/del = false
```

And the end-to-end proof, which is the one that matters (per U-1/F-6, RLS and privilege behaviour must be observed
**over HTTP with the anon key**, not via `SET ROLE`): a `PATCH`/`DELETE` against
`/rest/v1/public_vendors?id=eq.<some-active-vendor-id>` must return **42501 / 403 “permission denied for view
public_vendors”**, while a `GET` on the same URL still returns the row.

---

## U-16. Non-DML table privileges for `anon`/`authenticated` and the public-schema default ACL — security change applied, RUNTIME VERIFY

**Found by:** Phase 3.4.2 independent permission audit, against facts supplied for the target (PostgreSQL **17.12**,
migration execution role **`postgres`**) and confirmed structurally in the package: `0009` §9.1 is composed **only** of
`GRANT` statements, so it can widen an ACL but never narrow the bits the default ACL already put there.

**What was open.** On the target, the public-schema default ACL grants `anon` and `authenticated` a privilege set on
newly created tables that includes the four non-DML privileges — `MAINTAIN` (PG 17: `VACUUM`/`ANALYZE`/`CLUSTER`/
`REINDEX`/`LOCK`), `REFERENCES`, `TRIGGER`, `TRUNCATE`. Replaying the package would therefore hand every one of the 20
`public` tables to both public-facing roles with those four bits, none of which any PostgREST request path requires.
`TRUNCATE` in particular is a bulk destructive privilege sitting next to a key that ships in a browser bundle.

**Correction applied — two halves, deliberately separated in time:**

| Where | Statement | Covers |
|---|---|---|
| `0001_extensions_and_types.sql`, **head of file** (first executable statement) | `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM anon, authenticated;` | every table created **after** it, i.e. `0003`'s 20 tables and anything later |
| `0009_grants.sql` §9.9 | one `REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON <20 named tables> FROM anon, authenticated` | the tables that already exist by the time `0009` runs |

The ordering is the point: a default-privileges change never rewrites an existing ACL, so it must precede creation to bind;
and §9.9 sits **after** §9.1, so the intended DML set provably survives — §9.9 names **zero** DML privileges, and the
effective anon/authenticated grant count stays **129** (141 issued − 12 view-DML from U-15), byte-for-byte the Phase 3.4.1
figure.

**Why the 20 tables are listed by hand instead of `ALL TABLES IN SCHEMA public`.** At §9.9's position the schema also
holds the two `public_*` **views** created by `0006`, and the privilege set a view accepts is not a table's. Enumerating
makes the object set checkable against `0003` (verified: 20 names, 20 distinct, set equality with the created tables, no
views, no DML keywords) instead of depending on how the target classifies each relation.

**What is NOT claimed.**

1. **Nothing was applied.** No ACL, no `pg_default_acl` row and no `information_schema` view was observed; the effect is
   argued from statement text and order only.
2. **`FOR ROLE postgres` binds only objects created by `postgres`.** A table created by any other role keeps that role's
   own defaults. If the platform or a later operator creates public tables under a different name, this hardening does not
   reach them — probe `pg_default_acl` (below) rather than assuming one row covers the schema.
3. **A platform-managed default-privileges statement can undo it.** If the target carries an
   `ALTER DEFAULT PRIVILEGES … GRANT ALL ON TABLES TO …` that runs *after* `0001`, the four bits return for subsequently
   created tables. This is the table-side analogue of **U-10** (which describes the same hazard for function `EXECUTE`);
   the pre-apply query there is now a precondition for this item too, and the post-apply query below is the check that the
   hardening actually held.
4. **PG 17 only.** `MAINTAIN` does not exist before 17 — the statement errors on an older server. Target is 17.12; a
   downgrade invalidates both statements.
5. **A `WARNING` during apply is expected, not a failure.** Where a privilege was never granted, PostgreSQL reports that it
   *may not exist to revoke* and continues. That is the correct outcome for an already-narrow ACL.
6. **No claim about intent beyond the four bits.** `SELECT`/`INSERT`/`UPDATE`/`DELETE` from §9.1 are deliberately untouched
   (RLS is the intended boundary there, per blueprint §7.4 / U-15 point 4), and no attempt was made to harden `service_role`
   default privileges beyond the explicit §9.6–§9.8 set.

**Post-apply verification (read-only, run as the migration role):**

```sql
-- 1. the default ACL actually holds the revocation:
SELECT r.rolname AS for_role, d.defaclobjecttype, pg_get_userbyid(d.defaclrole) AS set_by,
       d.defaclacl
FROM pg_default_acl d JOIN pg_roles r ON r.oid = d.defaclsubject
WHERE d.defaclnamespace = 'public'::regnamespace
ORDER BY set_by, r.rolname;            -- anon/authenticated rows must show no /w* /x /T /U tokens

-- 2. no public-facing role keeps a non-DML privilege on a real table:
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee IN ('anon','authenticated')
  AND privilege_type IN ('MAINTAIN','REFERENCES','TRIGGER','TRUNCATE')
ORDER BY table_name, grantee, privilege_type;   -- expect 0 rows

-- 3. the DML we intended to preserve is still there (spot-check one table per grant shape):
SELECT has_table_privilege('authenticated','public.profiles','UPDATE') AS prof_upd,   -- true
       has_table_privilege('anon','public.site_settings','SELECT')    AS ss_sel,       -- true
       has_table_privilege('authenticated','public.vendors','TRUNCATE') AS v_trunc;     -- false

-- 4. independent of information_schema's token spelling:
SELECT c.relname,
       has_table_privilege('anon', c.oid, 'TRUNCATE')    AS a_trunc,
       has_table_privilege('anon', c.oid, 'REFERENCES')  AS a_refs,
       has_table_privilege('anon', c.oid, 'TRIGGER')     AS a_trigger,
       has_table_privilege('anon', c.oid, 'MAINTAIN')    AS a_maintain
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;                   -- every column false, 20 rows
```

Column 4 filters `relkind = 'r'`, so the two views are excluded by construction — the same scoping choice §9.9 makes.

---

## U-17. `service_role` was granted nothing while every privileged server path uses it — change applied, RUNTIME VERIFY

**Found by:** Phase 3.4.2 call-site census of the client factories and the server-side call sites that consume them. This
is the class of defect the export **cannot** show: `14-roles.json` proves `service_role` does not exist on the InsForge
source, so `12-grants-tables.json` has **no row** for it and `0009` §9.1–§9.3 faithfully reproduced a grant set in which the
role appears nowhere.

**The role mapping the census produced** (source is still InsForge-shaped; the right-hand column is the Supabase role the
credential maps to on the target):

| Factory / handle | Credential | Target role |
|---|---|---|
| `apps/web/lib/insforge.ts` `insforge` (browser) | anon key | **`anon`**, and **`authenticated`** once the SDK attaches the session JWT |
| `insforge-server.ts` `getUserClient(token)` L29 | user JWT | **`authenticated`** |
| `insforge-server.ts` `getAdminClient()` L11 / `getServerClient()` L56 | `serviceRoleKey` | **`service_role`** |
| `auth.adminDb` / `admin.adminDb` (from `getAuthenticatedAdmin` L110 / `getAuthenticatedSeller` L128) | via `getAdminClient()` | **`service_role`** |
| `functions/*.ts` `adminClient` / `insforge` w/ `INSFORGE_SERVICE_ROLE_KEY` | service key | **`service_role`** — dormant, see U-12 |

Every binding named `adminDb`, `db` (server) or `adminClient` was traced back to one of the privileged factories; **0**
sources outside them exist.

**Why the missing grants are fatal and not merely untidy.** `service_role` has `BYPASSRLS` but is **not** a superuser.
`BYPASSRLS` suppresses row filtering; it does not confer `SELECT`/`INSERT`/… on an object. Combined with the verified
fact that the public-schema default ACL does **not** grant `service_role` normal CRUD on new tables, applying the package
as it stood would leave every privileged server path returning **42501** — measured blast radius includes
`apps/web/app/layout.tsx` (site_settings read ⇒ the whole layout), all `api/admin/**` and `api/seller/**` routes,
`api/analytics/track` (ingest), the membership-payment flow, and `lib/download/resolve.ts` (download resolution, i.e.
paid delivery).

**Correction applied — `0009` §9.6–§9.8, derived only from observed call sites:**

| Section | Content | Count |
|---|---|---|
| §9.6 | table privileges for `service_role`, one privilege per statement, **no** `GRANT OPTION` | **36** privileges over **17** tables |
| §9.7 | `USAGE` on the two analytics sequences (the only sequence-consuming role in practice) | **2** |
| §9.8 | `EXECUTE` on `public.log_storage_egress` — **forced by §9.4 itself**, which strips `service_role`'s inherited PUBLIC grant | **1** |

The trigger chain needed nothing extra: all 16 `SECURITY DEFINER` functions in `0005` are `search_path`-pinned, so
`0007`'s 7 triggers run their side effects as the owner (`postgres`), and `log_storage_egress` being `DEFINER` is why
§9.6 needs only `SELECT` on `storage_egress_logs` rather than `INSERT`.

**Deliberately excluded, with the condition that would re-open each:**

| Excluded | Why | Re-opens if |
|---|---|---|
| `licenses`, `license_activations` | reachable only from the dormant Deno handlers (**U-12**) | those functions are ported and wired |
| `seller_withdrawals` | every call site runs on `getUserClient(token)` ⇒ `authenticated` | a server path starts writing it directly |
| both `public_*` views | **0** `service_role` call sites, and U-15 just removed their DML | someone reintroduces view-based writes |
| `SELECT` on the 3 analytics tables | written as `service_role`, never read as it | an admin report reads them server-side instead of via `analytics_report` |
| `DELETE` everywhere except `orders`, `product_download_sources` | the census shows deletes as `service_role` only on those two | another `.delete()` moves onto a server client |
| `GRANT OPTION`, class-wide `WITH GRANT OPTION`, schema `CREATE` | never needed by the app | — (would be a privilege-escalation review, not a fix) |

**What is NOT claimed.**

1. **Not applied, not observed.** No `has_table_privilege()` was run; the grant set is verified as text, ordering and
   arithmetic only.
2. **Minimality is bounded by the census.** One RPC name is computed at runtime
   (`apps/web/app/api/admin/membership-payments/route.ts` L88-L89, a ternary over two names) and both resolve to
   `getUserClient(admin.token)`; a future dynamically-named `.rpc(` on a server client could need EXECUTE that §9.8 does not
   cover. U-11's five no-call-site functions stay un-granted for `service_role` on the same basis.
3. **Key hygiene is not something SQL can enforce.** "Server-only" is a property of the application build, not of the
   migration. `NEXT_PUBLIC_*` exposure of a service key would defeat §9.6 completely, and the `functions/*` handlers that
   read `INSFORGE_SERVICE_ROLE_KEY` (**U-12**) must not be ported carelessly — nothing here proves the current bundle is
   clean.
4. **The source platform still has no `service_role` at all.** This is a target-side addition, not parity work, so a
   re-export of the live grants will not reproduce §9.6–§9.8; if the package is regenerated, these three sections must be
   carried over by hand (they are labelled `CHANGE OF BEHAVIOUR`, normalisation **N16**).
5. **`enforce_profile_update_guard()` compatibility is argued, not proven.** `0005` already contains a
   `v_jwt_role = 'service_role'` branch that pins `NEW.role` and refuses the admin profile, so §9.6's `profiles` grants are
   consistent with the intended design — but whether Supabase's REST layer actually delivers that claim shape is **U-4**.

**Post-apply verification (read-only, run as the migration role):**

```sql
-- the exact §9.6 matrix, re-derived from the catalog (expect 36 rows matching the section):
SELECT x.relname, x.privileges
FROM (
  SELECT c.oid, c.relname,
         unnest(c.relacl) AS privileges
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
) x
WHERE split_part(x.privileges::text, '/', 1) = 'service_role'
ORDER BY x.relname, x.privileges;

-- sequences: USAGE only, on exactly the two §9.7 names:
SELECT c.relname,
       has_schema_privilege('service_role','public','USAGE') AS schema_usage,
       pg_catalog.has_sequence_privilege('service_role', c.oid, 'USAGE')  AS usg,
       pg_catalog.has_sequence_privilege('service_role', c.oid, 'SELECT') AS sel
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'S';

-- functions: EXECUTE restored where §9.4 removed it, except for the one RPC §9.8 grants back:
SELECT p.proname,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS sr_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('log_storage_egress','is_admin','analytics_report')
ORDER BY proname;                 -- log_storage_egress = true
```

Then the behavioural proof, which is the one that matters: with the service key **on the server only**, issue the four
operations that were previously unprivileged — `GET /rest/v1/site_settings?select=*`, an
`INSERT /rest/v1/analytics_page_views`, a `PATCH /rest/v1/profiles`, and `POST /rest/v1/rpc/log_storage_egress` — and each
must return **2xx**, while a table absent from §9.6 (e.g. `GET /rest/v1/license_activations`) must still fail **42501**.
That second half is the test that the grant set stayed minimal rather than accidentally wide.
