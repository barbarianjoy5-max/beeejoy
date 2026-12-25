# PHASE 3.1 — INDEPENDENT STATIC SQL AUDIT

**Target reviewed:** `supabase/migrations/` (13 SQL files, 2 MD files) against `supabase/audit/` exports.
**Method:** every number below was re-derived from the files on disk in this session. No prior
verification summary from Phase 2, 2.5 or 3 was trusted as evidence.
**Execution:** none. No database was contacted, no SQL was run, no file outside this report was
modified, no Git command that changes state was issued.

---

## 0. Integrity statement (read this first)

Independent auditing produced **three false results from my own probe commands** before the correct
measurement was obtained. They are listed because a reviewer who trusts "the auditor ran a check"
without seeing this would be misled:

| # | Broken probe | Wrong output it produced | Cause |
|---|---|---|---|
| P-1 | `'^ALTER TABLE . ADD CONSTRAINT'` over `0004` | `emitted=0`, "all 20 tables have no PK" | `.` matches exactly one character; `\S+` needed |
| P-2 | `REFERENCES ([\w\.]+) \(([^)]+)\)` over `04-constraints.json` | "28 invalid FK references" | real text is `REFERENCES products(id)` — no space before `(` |
| P-3 | `11-policies.json` → `.rows`, `08-functions-app.json` → `.funcname`, `13-grants-functions.json` → `.funcname` | "live policies: 0 missing", "app functions exposed to PUBLIC: 0" | actual properties are `.policies`, `.proname`, `.routine_name` |

Every finding in §2 was therefore re-measured after the probe was fixed, and each is backed by the
corrected command in §7. **P-3 is itself a finding**: the export artifacts use inconsistent root
keys (`rows` everywhere except `11-policies.json`, which uses `policies`), which is exactly the kind
of silent-zero trap that makes a vacuous "PASS".

---

## 1. Verdict summary — the 15 required checks

| Req | Item | Verdict | Decisive evidence |
|---|---|---|---|
| 1 | 20 tables, correct primary keys | **PASS** | 20 `*_pkey PRIMARY KEY` statements; 0 tables missing one; all single-column |
| 2 | 28 FKs reference valid tables/columns | **PASS** | `invalid FK references: 0 of 28` |
| 3 | 103 constraints present exactly once | **PASS** | `emitted=103 expected=103 uniqueEmitted=103`, MISSING=0, EXTRA=0 (byte-exact vs catalog) |
| 4 | Both sequences precede dependent defaults | **PASS** | `CREATE SEQUENCE` at L27–28; first `CREATE TABLE` at L32 |
| 5 | Both generated analytics columns | **PASS** | `GENERATED ALWAYS AS (analytics_dhaka_day(occurred_at)) STORED` on both, as final column |
| 6 | 47 indexes valid, no constraint duplicates | **PASS** | 47 emitted; 0 name collisions with the 103 constraints; 0 intra-file duplicates; 0 unknown tables; 0 columns absent from catalog; 80 − 47 = 33 = exactly 20 pkey + 13 unique |
| 7 | 21 functions, correct dependencies/ordering | **REQUIRES RUNTIME VERIFICATION** (see F-5, F-6) | 21 defined, each once; bodies reference only `public.*` tables; **but** `is_admin()` is `LANGUAGE sql` and its body reads `public.profiles`, created one file later |
| 8 | 12 PUBLIC EXECUTE exposures addressed by exact REVOKEs | **PASS** | 12 exposed ↔ 12 revoked; "exposed but NOT revoked" = empty; "revoked but NOT exposed" = empty |
| 9 | 45 active RLS policies match the blueprint | **PASS** | 45 executable `CREATE POLICY`; exactly 1 of 46 live absent (the quarantined one); 0 invented names; 0 cmd/roles mismatches; 0 predicates not found verbatim |
| 10 | Quarantined egress policy cannot execute | **PASS** | `9002_unresolved_policies.sql`: **0 executable lines**; the string `Service role insert egress logs` appears un-commented in **no** file |
| 11 | 8 portable vs 4 excluded triggers | **PASS** | 7 in `0007` + 1 in `9001`; 0 `system.` references; no LEAK line for any of the 4 excluded trigger names; all 8 referenced functions defined exactly once in the package |
| 12 | `9001`–`9004` + `UNRESOLVED-ITEMS.md` excluded from base sequence | **FAIL** | see F-1 and F-2 — the separation is a filename convention only, and `0009` depends on `9001` in the reverse direction |
| 13 | Admin UUID unchanged | **PASS** | `identical: True`; one unique string `e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d`, 2 EXEC occurrences (0002 L41, 0005 L589) |
| 14 | No password data or secrets | **PASS** | `password` → **0** matches package-wide (incl. comments); no JWT (`eyJ…`), no `postgres://`, no `supabase.co`, no key material; the only `service_role` hits are role-name string literals inside the guard |
| 15 | No statement modifies data or disables security | **PASS (with one documented exception)** | 0 `DROP`/`TRUNCATE`/`DELETE FROM`/`COPY`/`ALTER ROLE`/`ALTER SYSTEM`/`BYPASSRLS`/`OWNER TO`/`DISABLE·FORCE ROW LEVEL SECURITY`/`GRANT … TO PUBLIC`/`ALTER DEFAULT PRIVILEGES`; all DML is inside `$function$` bodies (0 top-level DML in 0005/9001); the 2 top-level `SELECT setval(...)` in 0009 are intentional and touch only the new sequences |

**Blocking finding not covered by items 1–15:** `0003_tables.sql` **cannot execute** — see F-3.

---

## 2. Failures and defects

### F-1 `9001`–`9004` **will** be applied by the base migration sequence — FAIL (severity: high)

All four files sit inside `supabase/migrations/` and contain SQL. `supabase db push` /
`supabase migration up` apply **every** `.sql` file in that directory in lexicographic order; there is
no ignore mechanism, and nothing in the filenames marks them as excluded. Measured executable content:

| File | Executable lines | Content |
|---|---|---|
| `9001_deferred_auth_trigger.sql` | **24** | `CREATE OR REPLACE FUNCTION handle_new_user()` **and** `CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users …` (L52) |
| `9002_unresolved_policies.sql` | 0 | safe by construction |
| `9003_verify_auth_uid.sql` | 12 | `SELECT` probes |
| `9004_verify_schema_parity.sql` | 30 | `SELECT` probes |

Consequences: the auth trigger that the design defers until *after* the user backfill is created
*during* the schema push; the probes execute as the migration role and become recorded migrations;
and any failure in `9001` (e.g. an existing `on_auth_user_created`) aborts the push.
`README.md` L4 warns "Do not apply with `supabase db push` u[nchecked]" — a warning is not a control.

**Remediation:** move `9001`–`9004` out of `supabase/migrations/` (e.g. `supabase/deferred/` and
`supabase/verify/`), leaving only `0001`–`0009` in the applied directory.

### F-2 `0009` depends on `9001` — missing dependency, FAIL (severity: high)

`0009_grants.sql:203` → `REVOKE ALL ON FUNCTION public.handle_new_user FROM PUBLIC;`
`handle_new_user()` is defined **only** in `9001_deferred_auth_trigger.sql:28` (verified: `0005`
contains no such definition; package-wide executable hits for that signature = `0009 L203` reference +
`9001 L28` definition). So the base sequence is not self-contained:

* apply `0001`–`0009` only → **0009 aborts** with `function public.handle_new_user() does not exist`;
* apply everything in directory order → contradicts the documented deferral (F-1).

The package is simultaneously "9001 is deferred" and "0009 requires 9001". Both cannot hold.
**Remediation:** either define `handle_new_user()` in `0005` (Supabase-shaped, single copy) and keep
only the trigger in the deferred file, or move that one `REVOKE` into `9001`.

### F-3 `0003_tables.sql` L65 contains the literal type `USER-DEFINED` — FAIL (severity: blocking)

```
CREATE TABLE IF NOT EXISTS public.product_download_sources (id uuid NOT NULL DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL, provider USER-DEFINED NOT NULL, … status USER-DEFINED NOT NULL DEFAULT
 'active'::download_source_status, …);
```

Package-wide scan: `0003_tables.sql L65 count=2 [EXEC - would fail]`, no other file affected. This is
`information_schema.columns.data_type` output leaking into DDL: the export records the *category*
("USER-DEFINED") rather than `udt_name`. Executing `0003` raises
`ERROR: type "user-defined" does not exist`, so **the base sequence stops at file 3 of 9** and every
downstream object (constraints, indexes, functions that write that table, its policies, its grants)
is never created.

Provenance — this blocker was **already identified in Phase 2** (`PHASE-2-COMPATIBILITY-REPORT.md`
I-6: "`product_download_sources.provider` and `.status` are `USER-DEFINED`") and the remedy was
partially applied in Phase 3: `0001` does create both enum types
(`download_provider` 8 labels, `download_source_status` 3 labels), but the column *declarations* were
never repaired, and `PHASE-3-PREPARATION-REPORT.md` does not mention `USER-DEFINED` at all.

Correct values, derivable from the artifacts: `status` is provably `download_source_status` (its own
default cast `'active'::download_source_status`); `provider` is `download_provider` **by elimination**
(only 2 `USER-DEFINED` columns exist, and only 2 enum types exist). Because that second half rests on
elimination rather than on a recorded `udt_name`, the fix must be confirmed against live
`information_schema.columns.udt_name` (not exported) before applying.

**Remediation (2 tokens on one line):** `provider USER-DEFINED` → `provider download_provider`;
`status USER-DEFINED` → `status download_source_status`.

### F-4 `is_admin()` is created before the table it reads — REQUIRES RUNTIME VERIFICATION (severity: medium)

`0002_helper_functions.sql` defines `public.is_admin()` as `LANGUAGE sql` whose body contains
`FROM public.profiles`, but `public.profiles` is created in `0003_tables.sql`. Whether
`CREATE FUNCTION` fails depends on `check_function_bodies` semantics for SQL-language bodies —
this cannot be settled offline. `is_vendor()` is `LANGUAGE plpgsql` (validated lazily) and
`analytics_dhaka_day()` references no user relation, so `is_admin()` is the only exposure.

**Remediation (deterministic, no runtime dependency):** keep `analytics_dhaka_day()` in `0002`
(it *must* precede `0003`, because a generated-column expression requires an existing IMMUTABLE
function) and move `is_admin()`/`is_vendor()` to a new file between `0003` and `0008`, or add
`SET check_function_bodies = off;` to the head of `0002`. The latter is safe here because `0008`
(33 `is_admin()` call sites) and `0007` (trigger functions) still run afterwards.

### F-5 `9001`'s trigger creation is not idempotent — FAIL, repeatability (severity: medium)

`CREATE TRIGGER IF NOT EXISTS` → **0** hits; `DROP TRIGGER` → **0** hits. PostgreSQL has no
`IF NOT EXISTS` form for triggers, so a re-run, or a Supabase project that already ships its own
`on_auth_user_created`, fails with `trigger "on_auth_user_created" for relation "auth.users" already
exists`. **Remediation:** prepend `DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;`.

### F-6 `9003` cannot prove what it claims as written — REQUIRES RUNTIME VERIFICATION (severity: medium)

`9003` §2 asserts "anon context: uid MUST be NULL and profiles must read as 0 rows" via
`SELECT count(*) … FROM public.profiles`, but executed as the migration role (`postgres` /
`supabase_admin`, owner-like and BYPASSRLS) that count is the full table, not the anon-visible view,
and `auth.uid()` returns NULL for the trivial reason that no JWT was ever issued. The file's own
comments say "run with the anon key, no login" — the *method* is right, the *medium* (a file executed
in the migration stream) is wrong. **Remediation:** run these probes through PostgREST with each key,
or `SET ROLE anon;` first, and keep the file outside `supabase/migrations/` (F-1).

### F-7 No finding for several feared defects (recorded so they are not re-audited)

* **Duplicate definitions:** none. Every object is defined once. The only "duplicate" surfaced was an
  artifact of my own regex (`_key`/`Admins` etc. captured from quoted policy names). 21 functions,
  20 tables, 45 policies, 47 indexes, 2 views, 2 types, 2 sequences, 8 triggers — no collisions.
* **Circular dependencies:** none detectable. All FKs point from a later-declared table to an
  earlier-keyed one within one file, and no function body reads a table created after `0003`.
* **Generated-column loss:** repaired correctly. `25-full-schema-export.sql` has 0 `GENERATED ALWAYS`
  and the columns appear as plain `date`; `0003` carries the full clause. Verified on disk, L32/L35.
* **Missing primary keys in the export:** the Phase-3 claim holds under re-measurement
  (`PRIMARY KEY` = 0, `pkey` = 0 in `25`), and `0004` supplies all 20 from `04-constraints.json`.
* **Column fidelity:** independent test not run in any earlier phase — all 20 tables' DDL column lists
  reconciled against `03-columns.json`: `tables with column diffs: 0 of 20`, 215 catalog columns.

---

## 3. Ordered dependency graph

### 3.1 Inter-file (measured, arrows = "must precede")

```
0001_extensions_and_types.sql   CREATE EXTENSION pgcrypto, vector ; CREATE TYPE download_provider,
      │                          download_source_status
      ▼
0002_helper_functions.sql       analytics_dhaka_day (IMMUTABLE) ─┐ required by 0003 generated cols
      │                          is_admin, is_vendor             │ ⚠ F-4 forward reference
      ▼                                                          │
0003_tables.sql  (2 seq L27-28 → 20 tables L32+ L65 ⚠ F-3) ◄─────┘
      ▼
0004_constraints_and_indexes.sql  PK×20 (L21) → UNIQUE×13 (L45) → CHECK×42 (L60) → FK×28 (L110) → INDEX×47
      ▼        (every FK target is keyed in the PK block above it — verified by line order)
0005_app_functions.sql   17 functions; bodies touch only public.* tables (verified)
      ▼
0006_views.sql           public_software_releases, public_vendors (pg_get_viewdef text)
      ▼
0007_app_triggers.sql    7 triggers → 7 functions from 0005
      ▼
0008_rls_policies.sql    20 × ENABLE ROW LEVEL SECURITY + 45 policies
      ▼                  uses auth.uid() ×24, is_admin() ×33 (0002), search_path pinned at L11
0009_grants.sql          141 table + 15 function GRANT → 2 commented seq GRANT → 12 REVOKE → 2 setval
      │                  ⚠ F-2 L203 REVOKEs handle_new_user(), defined only in 9001
      ├─ 9001_deferred_auth_trigger.sql  (function + trigger on auth.users) ⚠ F-1, F-5
      ├─ 9002_unresolved_policies.sql    (0 executable) ✔
      ├─ 9003_verify_auth_uid.sql        (read-only probes) ⚠ F-1, F-6
      └─ 9004_verify_schema_parity.sql   (read-only probes) ⚠ F-1
```

`UNRESOLVED-ITEMS.md`, `README.md` are Markdown — the CLI applies `.sql` only ✔ no risk there.

### 3.2 Statements requiring Supabase runtime verification (cannot be settled statically)

| Ref | Object | Why runtime |
|---|---|---|
| R-1 | `auth.uid()` ×24 policies + ×9 function bodies | InsForge implementation never exported; equivalence with GoTrue JWT unproven (U-1) |
| R-2 | `is_admin()` ×33 policy predicates | fails **closed** if R-1 breaks: 33 of 45 policies deny rather than over-grant |
| R-3 | `CREATE EXTENSION pgcrypto/vector … WITH SCHEMA public` | Supabase requires extension creation to run as superuser / via its own extension API |
| R-4 | 10 FKs → `auth.users(id)` | requires the applying role to hold `REFERENCES` on a platform-owned table |
| R-5 | Guard assumptions A1/A2/A3 (`request.jwt.claims`, `v_direct`, claim key `role`) | U-4; probe F-6 |
| R-6 | `handle_new_user()` reading `raw_user_meta_data` | GoTrue column names/version (U-6, I-1) |
| R-7 | 12 `REVOKE … FROM PUBLIC` durability | Supabase default privileges may re-grant on new objects (U-10) |
| R-8 | `is_admin()` creation order vs `check_function_bodies` | F-4 |
| R-9 | `download_provider` label set incl. `'insforge_storage'` | labels recovered from `migrations/20261209173000_download-sources.sql`, not from live `pg_enum` (U-2) |
| R-10 | Enum type of `product_download_sources.provider` | elimination only; live `udt_name` not exported (F-3) |

---

## 4. Unsafe grants (requested category)

Measured from `0009`: **156 GRANTs — 71 to `anon`, 85 to `authenticated`**, one privilege per
statement, format `GRANT <priv> ON public.<t> TO <role>;`. `anon` receives `INSERT`, `UPDATE` and
`DELETE` on business tables (visible at L19–24: `categories`, `free_download_controls`, …). No grant
is issued to `PUBLIC`, and no `ALTER DEFAULT PRIVILEGES` exists.

Assessment: **not a regression introduced by this package** — it reproduces the live privilege map
(`12-grants-tables.json`, 295 rows), and Phase 2 already recorded it as I-10. Row-level safety rests
entirely on RLS: all 20 tables get `ENABLE ROW LEVEL SECURITY` in `0008` (set-equality vs `0003`
tables: **0 tables without ENABLE RLS**). Recommendation, out of scope here: after R-1/R-2 pass,
revoke `anon` write privileges table-by-table where no policy permits them — e.g. `storage_egress_logs`
now has no INSERT policy at all, so its anon `INSERT` grant is inert but misleading.

---

## 5. Corrections to earlier phases

| # | Earlier claim | Independent result |
|---|---|---|
| C-1 | Phase 3 report L55 "43 plain + 4 standalone unique" | **Confirmed.** `25` holds 43 `CREATE INDEX` + 17 `CREATE UNIQUE INDEX` = 60; 13 collide with UNIQUE constraint names and are skipped → 47 = 43 + 4 ✔ |
| C-2 | Phase 2 L19 / Blueprint L20 "`05-indexes.json` 80 rows = 43 explicit + 37 constraint-backed" | Total **80 across 20 tables confirmed** ✔, but the split is wrong: **33** are constraint-backed (20 pkey + 13 unique) and **47** are real indexes. The "4 extra" are legitimate standalone/partial unique indexes that a naive implementation would drop |
| C-3 | "24 policies depend on `auth.uid()`" | Confirmed as a call count (`auth.uid(` ×24). Newly measured companion figure: **`is_admin()` ×33**, unqualified, resolved through `SET search_path` at `0008` L11 |
| C-4 | Phase 3 report §"export defects" (4 items) | **Incomplete.** A 5th, blocking defect (`USER-DEFINED`) exists in `0003` and was known in Phase 2 (I-6) yet never carried into the Phase-3 deliverable or its unresolved list |
| C-5 | "`9002` is fully commented, so the quarantine holds" | **True and re-confirmed** (0 executable lines) — but the *same* reasoning was used to treat `9001` as separate, and `9001` is **not** inert (24 executable lines) |

---

## 6. Conclusion

The package is **not safe to apply**. Items 1–6 and 8–15 of the audit brief pass on measured
evidence; the reconciliation quality of `0004` (byte-exact against the constraint catalog), `0008`
(predicate-verbatim) and `0009` (exact REVOKE set equality) is genuinely high.

Three defects must be closed first, in this order:

1. **F-3** `0003` L65 — `USER-DEFINED` → the two enum types. Without this nothing past file 3 applies.
   Confirm `provider`'s type against live `udt_name` (R-10) rather than by elimination alone.
2. **F-1 + F-2 + F-5** — relocate `9001`–`9004` out of `supabase/migrations/`, break the
   `0009 → 9001` dependency, and make the trigger creation idempotent.
3. **F-4** — split `0002` (or disable body checking) so `is_admin()` is defined after `public.profiles`.

Then run `9003`/`9004` as *verification*, not as migrations (F-6), against R-1 … R-10.
Nothing in this audit changed the package; no fix has been applied.

---

## 7. Reproduction (the corrected commands)

```powershell
cd D:\beeejoy.com\supabase\migrations

# 3. constraints: byte-exact reconciliation + 1. PK coverage
$f=@(Get-Content 0004_constraints_and_indexes.sql | ? {$_ -match '^ALTER TABLE \S+ ADD CONSTRAINT'})
$exp=@((Get-Content ..\audit\04-constraints.json -Raw|ConvertFrom-Json).rows | %{
  "ALTER TABLE public.$($_.table_name) ADD CONSTRAINT $($_.conname) $($_.def);"})
"emitted=$($f.Count) expected=$($exp.Count) unique=$(($f|Sort-Unique).Count)"   # 103/103/103
$f | ? {$exp -notcontains $_}; $exp | ? {$f -notcontains $_}                     # both empty

# 2. FK targets
$live=(Get-Content ..\audit\04-constraints.json -Raw|ConvertFrom-Json).rows|? contype -eq 'f'
# regex: 'REFERENCES ([\w\.]+)\s*\(([^)]+)\)'   ->  invalid FK references: 0 of 28

# 4. sequences before tables
Select-String 0003_tables.sql -Pattern '^CREATE SEQUENCE'   # L27, L28 (first CREATE TABLE = L32)

# 5. generated columns
Select-String 0003_tables.sql -Pattern 'GENERATED ALWAYS AS \(analytics_dhaka_day\(occurred_at\)\) STORED'

# 6. indexes: 47, and the 80/33/47 reconciliation
$ix=@(Get-Content 0004_constraints_and_indexes.sql|?{$_ -match '^CREATE (UNIQUE )?INDEX'})   # 47
$cn=@((Get-Content ..\audit\04-constraints.json -Raw|ConvertFrom-Json).rows|%{$_.conname})
$ix|%{[regex]::Match($_,'^CREATE (?:UNIQUE )?INDEX (\w+)').Groups[1].Value}|?{$cn -contains $_}   # empty
@((Get-Content ..\audit\05-indexes.json -Raw|ConvertFrom-Json).rows).Count                          # 80

# 8. PUBLIC exposure vs REVOKE (note the property names)
$app=@((Get-Content ..\audit\08-functions-app.json -Raw|ConvertFrom-Json).rows|%{$_.proname})
$pub=@((Get-Content ..\audit\13-grants-functions.json -Raw|ConvertFrom-Json).rows|?{$_.grantee -eq 'PUBLIC'}|%{$_.routine_name}|Sort-Unique)
$pubApp=@($app|?{$pub -contains $_})                                                               # 12
$rv=@(Select-String 0009_grants.sql -Pattern '^REVOKE ALL ON FUNCTION public\.(\w+)'|%{$_.Matches[0].Groups[1].Value})  # 12
compare $pubApp $rv                                                                                 # no difference either way

# 9./10. policies (root key is .policies, NOT .rows)
$policies=@(Get-Content ..\audit\11-policies.json -Raw|ConvertFrom-Json).policies                   # 46
@(Get-Content 0008_rls_policies.sql|?{$_ -notmatch '^\s*--' -and $_ -match 'CREATE POLICY'}).Count  # 45
@(Get-Content 9002_unresolved_policies.sql|?{$_.Trim() -ne '' -and $_ -notmatch '^\s*--'}).Count    # 0

# 13./14. UUID and secrets
Select-String *.sql -Pattern 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'   # 2 EXEC lines
Select-String *.sql -Pattern 'password'                              # 0
Select-String *.sql -Pattern 'eyJ[A-Za-z0-9-_]{20,}|postgres(ql)?://|supabase\.co'   # 0

# 15./F-3. dangerous statements and the blocking token
Select-String *.sql -Pattern 'DROP |TRUNCATE|DISABLE ROW LEVEL|FORCE ROW LEVEL|BYPASSRLS|ALTER SYSTEM|OWNER TO'
Select-String *.sql -Pattern 'USER-DEFINED'   # 0003_tables.sql L65  <-- F-3

# F-2. the reverse dependency
Select-String 0009_grants.sql -Pattern 'handle_new_user'          # L203 REVOKE
Select-String *.sql -Pattern 'FUNCTION public.handle_new_user'    # 0009 L203, 9001 L28
```
