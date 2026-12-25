# PHASE 3.3 — FINAL INDEPENDENT MIGRATION PACKAGE AUDIT

**Audited package:** `supabase/migrations/` (9 `.sql` + 2 `.md`) and `supabase/deferred/` (4 `.sql` + 1 `.md`)
**Audit date:** 2026-12-25
**Method:** static analysis only. Every number below was re-derived from the files on disk in this
session. No figure was carried forward from `PHASE-3.1-INDEPENDENT-REVIEW.md` or
`PHASE-3.2-REPAIR-REPORT.md`; where a Phase 3.2 claim was re-measured and agreed, that is stated
explicitly, and where it did not survive re-measurement it is reported as a finding.

---

## 0. Boundary attestation

| Prohibition | Status | Evidence |
|---|---|---|
| No database connections | **Honoured** | No client, driver, CLI or HTTP call was invoked. |
| No SQL execution | **Honoured** | Every figure comes from text/JSON parsing (`Get-Content`, `Select-String`, `ConvertFrom-Json`, .NET regex). |
| No file modifications | **Honoured** | The only file written is this report. No `SearchReplace`, no temp script was created. |
| No Git operations | **Honoured** | No `git` command was run in this phase, not even read-only. Working-tree preservation is therefore attested by tool inventory rather than by a `git status` measurement. |
| No commits / deployment | **Honoured** | Nothing committed, pushed, linked or deployed. |
| Preserve all working-tree changes | **Honoured** | No create/rename/delete touched any pre-existing file. |

**Note on the rejected file.** The harness reported that changes to
`supabase/migrations/0003b_security_helpers.sql` were rejected. Verified from disk: neither
`0003b_*` nor `0003z_*` exists, and the directory contains exactly 9 `.sql` files with prefixes
`0001`–`0009` (`nonstandard=0`). The rejection therefore left the package in the state described in
this audit; no orphan or duplicate helper file was introduced.

---

## 1. Classification summary

| # | Verification item | Result |
|---|---|---|
| 1 | 9 base files correctly ordered | **PASS** |
| 2 | 20 tables / 103 constraints / 47 indexes complete | **PASS** |
| 3 | 20 functions + 2 generated analytics columns correct | **PASS** |
| 4 | `is_admin()` / `is_vendor()` after their dependencies | **PASS** |
| 5 | Admin UUID and security logic unchanged | **PASS** |
| 6 | 45 RLS policies present and correctly ordered | **PASS** |
| 7 | Grants and revokes reference existing functions | **PASS** |
| 8 | No deferred SQL inside `supabase/migrations/` | **PASS** |
| 9 | Deferred files have a clear, safe execution order | **PASS** (advisory A-2) |
| 10 | `9001` cannot activate the Auth trigger before its gate | **PASS** (advisory A-1) |
| 11 | No base migration depends on a deferred-only object | **PASS** |
| 12 | No anonymous egress write policy accidentally enabled | **PASS** (residual behaviour → runtime) |
| 13 | No secrets, passwords, or user records present | **PASS** |
| 14 | All unresolved runtime assumptions accurately documented | **FAIL** (D-1, D-2, D-3; advisory A-3) |
| — | Static applicability to an empty Supabase project | **REQUIRES RUNTIME VERIFICATION** (9 external requirements, §16) |

No item in criteria 1–13 was a FAIL. The single FAIL is confined to two sentences of English prose in
`README` files and one omission in a register; it does not touch any executed statement.

---

## 2. Item 1 — Base file ordering: PASS

Measured:

```text
count=9
enumeration=0001_extensions_and_types.sql > 0002_helper_functions.sql > 0003_tables.sql >
            0004_constraints_and_indexes.sql > 0005_app_functions.sql > 0006_views.sql >
            0007_app_triggers.sql > 0008_rls_policies.sql > 0009_grants.sql
prefixes_unique=9 of 9      ordinal_strictly_ascending=True
expected_sequence_ok=True   nonstandard_names=0
```

| File | Bytes |
|---|---|
| `0001_extensions_and_types.sql` | 2 499 |
| `0002_helper_functions.sql` | 2 342 |
| `0003_tables.sql` | 15 775 |
| `0004_constraints_and_indexes.sql` | 21 404 |
| `0005_app_functions.sql` | 44 249 |
| `0006_views.sql` | 1 818 |
| `0007_app_triggers.sql` | 2 876 |
| `0008_rls_policies.sql` | 10 909 |
| `0009_grants.sql` | 12 961 |

All four order-sensitive dependencies hold positionally: types/extensions (0001) precede the columns
that use them; the IMMUTABLE helper (0002 L24-27) precedes the generated columns (0003 L32/L35);
sequences (0003 L27-28) precede the `nextval()` defaults on the same lines; constraints/indexes (0004),
functions (0005), views (0006), triggers (0007), policies (0008) and grants (0009) follow their objects.

**Advisory A-3.** 8 of 9 files pin `SET search_path TO public, pg_temp`; `0001` does not. Harmless —
its four statements are fully schema-qualified — but it contradicts `migrations/README.md` L77 (N1),
which says the pin is applied "per file". Recorded under item 14.

---

## 3. Item 2 — Tables, constraints, indexes: PASS

### 3.1 Tables and columns (stronger than the requested count check)

```text
emitted_tables=20   catalog_tables=20 (02-tables.json rowCount=20)   set_difference=0
emitted_columns=215  catalog_columns=215  tables_with_diff=0
```

The column check parses each `CREATE TABLE` body at parenthesis-depth 0 and compares the extracted
column-name **set per table** against `03-columns.json` (excluding the 16 columns belonging to the two
views; 231 total − 16 view columns = 215). All 20 tables reconcile with zero missing and zero extra
columns. This independently confirms `migrations/README.md` L56 ("215 / 215") and closes Phase 3.1
finding F-3's completeness question at column granularity, not just row count.

`product_download_sources` carries all 16 catalog columns, with `provider download_provider` and
`status download_source_status NOT NULL DEFAULT 'active'::download_source_status` (`0003_tables.sql`
L83) — the Phase 3.2 enum repair is present on disk.

### 3.2 Constraints

```text
emitted_statements=103   names_unique=103   catalog=103 (04-constraints.json)
per-constraint (table + normalized definition) mismatch = 0
class blocks as emitted : PRIMARY KEY x20 -> UNIQUE x13 -> CHECK x42 -> FOREIGN x28   (4 runs, no interleaving)
class counts in catalog : p=20  u=13  c=42  f=28
first=P  last=F  PK_before_FK=True
```

Every one of the 103 emitted constraints matches the exported `def` text after whitespace
normalisation — this is a content check, not a count check. The four perfectly blocked class runs mean
no FK can precede its target PK, so table creation order in 0003 cannot strand a reference.

### 3.3 Indexes

```text
emitted=47  unique_names=47  present_in_catalog=47  def_mismatch=0
catalog rows=80   not_emitted=33   of_which_constraint_names=33   genuine_missing=0
47 + 33 = 80  ✓
```

All 33 catalog indexes that the package does not create are backing indexes of constraints emitted in
§4.1–§4.3 (the 20 `<table>_pkey` and the 13 unique-constraint names). Re-emitting them would abort with
*relation already exists*; skipping them is correct. This confirms `migrations/README.md` L59
("47 explicit + 13 from UNIQUE + 20 from PK") and N5 by construction rather than by assertion.

---

## 4. Item 3 — Functions and generated columns: PASS

### 4.1 Function census

```text
catalog_unique=21 (08-functions-app.json rowCount=21)
base_emitted=20        (0002 x1, 0003 SECTION 3.2 x2, 0005 x17)
deferred_emitted=1     (handle_new_user, ../deferred/9001 L33)
catalog_minus_base_excluding_handle_new_user = 0
base_minus_catalog = 0
```

20 + 1 = 21 with no gap in either direction. Every base function name resolves to a real live function,
and no live app function is silently dropped from the base sequence.

### 4.2 Function bodies vs. the live `pg_get_functiondef` export

```text
compared=20   mismatched=1  :: enforce_profile_update_guard
```

Each emitted definition was extracted with a depth-safe regex and byte-compared (CRLF-normalised,
trailing-`;` removed) against `08-functions-app.json → .def`. **19 of 20 are byte-identical.** The single
exception is the deliberate, header-flagged redesign (N7 / U-4), which is in scope of item 5 below.

### 4.3 Generated analytics columns

Catalog (`03-columns.json`, `is_generated = 'ALWAYS'`):

```text
analytics_download_clicks.click_date [date] = analytics_dhaka_day(occurred_at)
analytics_page_views.view_date       [date] = analytics_dhaka_day(occurred_at)
generated_total = 2   emitted_verbatim_click_date = True   emitted_verbatim_view_date = True
```

Exactly two generated columns exist live and exactly two are emitted, with the generation expression
reproduced character-for-character inside `GENERATED ALWAYS AS (…) STORED`. The prerequisite ordering is
satisfied: `analytics_dhaka_day` is declared `IMMUTABLE PARALLEL SAFE STRICT` at `0002` L24-27, which is
a hard requirement for a STORED generated column and would fail with *function must be IMMUTABLE* if the
helper were moved after the tables.

---

## 5. Item 4 — Helper definition order: PASS

Line positions measured in `0003_tables.sql`:

| Line | Object |
|---|---|
| 27–28 | `CREATE SEQUENCE …analytics_download_clicks_id_seq / …page_views_id_seq` |
| 32, 35 | the two analytics tables with their `GENERATED ALWAYS` columns |
| **89** | `CREATE TABLE IF NOT EXISTS public.profiles` |
| **107** | `CREATE TABLE IF NOT EXISTS public.vendors` |
| **137** | `CREATE OR REPLACE FUNCTION public.is_admin()` |
| **154** | `CREATE OR REPLACE FUNCTION public.is_vendor()` |

`profiles` (L89) and `vendors` (L107) both precede `is_admin()` (L137) and `is_vendor()` (L154), in the
same file, so the ordering is proof-bound rather than filename-dependent. This matters concretely:
`is_admin()` is `LANGUAGE sql`, and PostgreSQL parses a SQL-language body at `CREATE FUNCTION` time
under the default `check_function_bodies = on`. Phase 3.1 finding F-4 is closed.

`0002_helper_functions.sql` now contains exactly one function — the IMMUTABLE one that must precede the
tables — so the two constraints (helper-before-tables, helpers-after-tables) are not in conflict.

---

## 6. Item 5 — Admin UUID and security logic unchanged: PASS

### 6.1 UUID integrity

```text
UUID literals in the whole SQL package (base + deferred) = 3
distinct values = 1  (e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d)
occurrences per file: 0003_tables.sql total=2 executable=1 ; 0005_app_functions.sql total=1 executable=1
deferred/*.sql = 0
```

The variant scan is the strongest available static result: **no second, mistyped, truncated or
substituted UUID exists anywhere in the package.** Two occurrences are in executable position
(`0003` L147 inside `is_admin()`, `0005` L590 as `v_admin constant uuid`), one is the explanatory
comment at `0003` L125. This independently confirms `deferred/README.md` L115-117 and
`migrations/README.md` L100 ("executable in 0003 §3.2 and 0005").

Cross-check outside the package: a full-tree scan (4 292 non-vendor files) finds the UUID in exactly
**3 application files** — `apps/web/app/api/admin/download/[productId]/route.ts:9`,
`apps/web/lib/auth-context.tsx:439`, `apps/web/lib/insforge-server.ts:74` — which matches the
"3 application files" claim in `migrations/README.md` L100.

### 6.2 Security logic

`is_admin()` and `is_vendor()` are **byte-identical** to the live export (§4.2), i.e. they were
relocated and not rewritten — same `SECURITY DEFINER`, same `STABLE`, same pinned `search_path`, same
predicates. Of the remaining 18, 17 are byte-identical; the one exception was read verbatim
(`0005` L580-660) and is strictly **more** restrictive than live:

| Step | Behaviour | Direction vs live |
|---|---|---|
| 0 | `id`/`email` immutable for every caller | unchanged |
| 1 | `v_jwt_role IN ('anon','authenticated') AND v_uid IS NULL` → **RAISE** | closes the live fail-open |
| 2 | `service_role` refused on the admin row; `NEW.role := OLD.role` | new restriction |
| 3 | sole-admin row; DB session cannot change admin personal fields | unchanged |
| 4 | a second admin can never be created, even from a direct session | new restriction |
| 5 | no self role escalation | unchanged |
| 6 | non-admins pinned to `OLD.role` regardless | defence in depth |

No step widens any privilege; the admin UUID and the single-admin rule are preserved exactly.

---

## 7. Item 6 — RLS policies: PASS

```text
emitted=45  unique=45  catalog=46  invented=0
catalog_absent=1 :: storage_egress_logs / "Service role insert egress logs"
ENABLE ROW LEVEL SECURITY statements=20   tables carrying policies=20   order_violations=0
WITH CHECK clauses emitted=8   catalog policies with withCheck=9   (delta = the quarantined INSERT)
command distribution: SELECT=19  ALL=15  INSERT=5  UPDATE=4  DELETE=2   (sum=45)
auth.uid() policies=22   is_admin() policies=31   is_vendor() policies=0   neither=4
```

Every emitted policy name exists in `11-policies.json` (**invented=0**), and the only catalog policy not
emitted is the quarantined one — so the RLS set is complete by construction, not by count. Ordering was
checked per table: no `CREATE POLICY` precedes its table's `ENABLE ROW LEVEL SECURITY`
(`order_violations=0`). `0008` runs after `0003` §3.2, so the 31 `is_admin()`-gated policies reference an
already-defined function.

The four policies using neither identity primitive were enumerated, and all four are read-only:

```text
categories                 :: SELECT :: Public read categories
free_download_controls     :: SELECT :: Public read free download pause status
product_download_sources   :: SELECT :: Public read active download sources
site_settings              :: SELECT :: Allow public read on homepage animation setting
```

The in-file census in the `0008` header (L13-22: 45 of 46, 22 uid, 31 is_admin, 4 neither, fail-closed)
matches these measurements exactly — the Phase 3.2 correction of the earlier "24" is confirmed.

---

## 8. Item 7 — Grants and revokes: PASS

`0009_grants.sql`, executable statements only:

```text
GRANT=156   REVOKE=11   SELECT setval=2   SET search_path=1   ALTER DEFAULT PRIVILEGES=0
role mentions: anon=71   authenticated=85   PUBLIC=12   (71+85=156 = the GRANT total)
GRANT/REVOKE ON FUNCTION names referenced = 20 unique
   defined in base (0002+0003+0005) = 20   set difference = 0
handle_new_user in 0009: total=2   executable=0   (L197 and L199, both "--" comments)
public.* objects referenced in executable statements = 44   unresolved = 0
setval targets: analytics_download_clicks_id_seq (L217), analytics_page_views_id_seq (L218)
   both created at 0003 L27-28   ✓
```

Two conclusions:

1. **Every privilege target exists by the time 0009 runs.** The 20 function names all resolve inside the
   base sequence; the 2 views (`public_software_releases`, `public_vendors`) are created by `0006`, which
   precedes `0009`; both sequences come from `0003`.
2. **Phase 3.2 finding F-2 is genuinely closed.** `handle_new_user()` is referenced only in prose, so the
   base sequence can no longer abort on a function it never creates. The 11-vs-12 count note at L196-201
   is accurate, and the twelfth revoke lives at `../deferred/9001` L61, immediately after its function.

---

## 9. Item 8 — No deferred SQL inside `supabase/migrations/`: PASS

Executable-line scan across all 9 base files (comment lines removed) for
`auth.users | handle_new_user | ON auth. | storage.objects | storage.buckets | net.http | dblink | project_admin`:

```text
0004_constraints_and_indexes.sql -> 10 hits, all of the form:
    ALTER TABLE public.<t> ADD CONSTRAINT <t>_<col>_fkey FOREIGN KEY (<col>) REFERENCES auth.users(id) ...
all other files -> 0 hits
```

Supplementary scans over the package:

- `handle_new_user`, `on_auth_user_created`: **0** executable occurrences in `supabase/migrations/`.
- `CREATE TRIGGER` on an `auth.*` table: **0**.
- `storage.`, `net.`, `http.`, `dblink`, `system.`, `project_admin`: **0**.
- Cross-schema references in the whole base package, counted: **`auth.uid` = 35, `auth.users` = 10**.
  Nothing else outside `public`/`pg_temp` is touched.
- The quarantined policy name `Service role insert egress logs` appears once, in a comment
  (`0008` L16), never as SQL.
- The directory listing is 9 `.sql` files; no `9xxx_` file and no sub-letter file exists (`^9` count = 0).

The 10 `auth.users` foreign keys are a **platform** dependency, not a deferred-file dependency, and they
are disclosed inline at `0004` L103-109. They are the origin of findings D-1/D-2/D-3 in item 14 and of
external requirement R3 in §16.

---

## 10. Item 9 — Deferred execution order: PASS (advisory A-2)

Measured composition of `supabase/deferred/`:

| File | Lines | Blank | Comment | **Executable** | Statement kinds (executable) |
|---|---|---|---|---|---|
| `9001_deferred_auth_trigger.sql` | 69 | 4 | 39 | 26 | 1 `SET`, 1 `CREATE FUNCTION`, 1 `REVOKE`, 1 `DROP TRIGGER IF EXISTS`, 1 `CREATE TRIGGER` (+1 `INSERT` inside the body) |
| `9002_unresolved_policies.sql` | 50 | 3 | 47 | **0** | none — 100 % commented |
| `9003_verify_auth_uid.sql` | 70 | 6 | 57 | 7 | 3 `SELECT` only |
| `9004_verify_schema_parity.sql` | 49 | 3 | 16 | 30 | 3 `SELECT` only |

`deferred/README.md` describes exactly these inventories, gives an ordered procedure
(`0001..0009 → 9004 → 9003 → gate → 9001 → backfill/assert → 9004 again → 9002 decision`), states the
per-file gate, explains why the CLI cannot reach the folder, and supplies two application methods plus
four standing rules. The order is safe by construction: the only **writing** file (`9001`) is last, and
the two probes that precede it are read-only, so an out-of-order probe run cannot damage anything.

**Advisory A-2.** `9004` L12 states the expected function count as `functions=21` and names the column
`functions_expect_21` (L25), but the README runs `9004` immediately after the base sequence — where the
correct reading is **20**, since `handle_new_user()` arrives only with `9001`. The neighbouring labels
handle this properly (`policies=45(+1 quarantined)`, `triggers=7(+1 deferred)`), so this is an
inconsistency in one label rather than a wrong expectation. Impact: a reader could judge a correct base
apply as a parity failure. Documentation-only; no SQL effect.

---

## 11. Item 10 — `9001` cannot pre-activate the Auth trigger: PASS (advisory A-1)

| Gate layer | Measured |
|---|---|
| Directory | `9001` is in `supabase/deferred/`. The Supabase CLI scans only `supabase/migrations/`, so no automatic run can reach it. |
| Base-sequence isolation | 0 executable references to `handle_new_user` or `on_auth_user_created` anywhere in `supabase/migrations/`. |
| Project wiring | `supabase/` contains only `audit/`, `deferred/`, `migrations/` — there is **no `config.toml`**, so `supabase db push` cannot run at all until `init` + `link`. Recorded as a fact, not relied upon as the control (the README says the same at L13-17). |
| Idempotency | `DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;` at L68 immediately precedes `CREATE TRIGGER` at L69 — a re-run, or a project already shipping its own `on_auth_user_created`, cannot abort. |
| Preconditions | Header L19-20: apply only after GoTrue users exist, `public.profiles` is backfilled, and `9003` has proven `auth.uid()` over HTTP. |

The structural gate is real: activation requires a human to execute statements from a file the tooling
will never read.

**Advisory A-1.** The gate is procedural, not self-enforcing. Inside `9001` the `CREATE TRIGGER` at L69 is
unconditional — if an operator pastes the file before the backfill, the trigger attaches immediately and,
being `AFTER INSERT`, its failures will not surface as user-creation errors. An optional hardening (a
`DO` block asserting `count(public.profiles) = 0 OR count(public.profiles) = count(auth.users)` before the
trigger, raising otherwise) would make the gate mechanical. Not required for this phase; no file was
modified.

---

## 12. Item 11 — No base dependency on a deferred-only object: PASS

The set of objects created **only** by deferred files was derived from the executable inventories in §10:

- `9001` → `public.handle_new_user()`, trigger `on_auth_user_created`
- `9002` → nothing (0 executable lines)
- `9003` → nothing (SELECT-only)
- `9004` → nothing (SELECT-only)

Scanning all 9 base files for those two names in executable position returns **0**. Conversely,
`0009`'s 11 revokes and 156 grants all resolve inside the base sequence (§8), and `0007`'s 7 trigger
functions are all defined in `0003`/`0005` (`undefined_in_base=0`).

The base package is therefore self-contained with respect to the deferred folder. The dependency that
does exist is on **platform** objects (`auth.users`, `auth.uid()`, the `anon`/`authenticated` roles,
extension availability) — assessed separately in §16, which is what the brief's "additional review"
asks for.

---

## 13. Item 12 — No anonymous egress write policy enabled: PASS

```text
policies on storage_egress_logs emitted = 1  ("Admins read egress logs", FOR SELECT, USING (is_admin()))
INSERT policies on storage_egress_logs  = 0
INSERT policies anywhere                = 5  (manual_payment_submissions, order_items, orders,
                                             products, vendors)  — none on storage_egress_logs
WITH CHECK (true) in the whole package  = 0
USING (true) in the whole package       = 2  — both FOR SELECT, public read (categories,
                                               free_download_controls)
```

The catalog's unconditional `WITH CHECK (true)` INSERT policy is absent from `0008` and present only as
commented text in `9002` (0 executable lines), so U-7's exploit — any anonymous visitor inserting rows
that inflate `storage_quota_alerts.used_bytes` — **cannot be enabled accidentally** by applying this
package.

Two consequences, both intended and both needing runtime confirmation rather than static proof:

1. `0009` L76 and L149 still grant **table-level** `INSERT` on `storage_egress_logs` to `anon` and
   `authenticated` (faithful reproduction of the live grant set). With RLS enabled and no INSERT policy,
   PostgREST writes are still denied — RLS is the only barrier, which is exactly the design noted in the
   `0008` header and U-7. Tightening the grant set is blueprint §7.4, explicitly out of scope.
2. Egress logging will **fail closed** on first download unless `log_storage_egress()` (SECURITY DEFINER,
   therefore running as its owner, who is the table owner and thus outside RLS) succeeds regardless. That
   is a runtime property this audit cannot settle; U-7 already predicts visible breakage and prefers it
   over silent permissiveness.

---

## 14. Item 13 — No secrets, passwords, or user records: PASS

Scanned all 9 base `.sql`, all 4 deferred `.sql`, and both folder `README.md` / `UNRESOLVED-ITEMS.md`:

| Probe | Result |
|---|---|
| JWT-shaped tokens (`eyJ…` ≥ 8 chars) | **0** |
| `http://` / `https://` URLs | **0** |
| Hostnames on `*.insforge.* / *.supabase.* / *.vercel.*` | **0** |
| `password` / `passwd` (case-insensitive) | **0** |
| `api_key` / `apikey` / `secret =` / connection strings / `postgres://` | **0** |
| Email addresses, `+880…` numbers, 10-digit BD mobile patterns | **0** |
| Data-bearing DML outside function bodies (`INSERT INTO public.… VALUES`, `COPY … FROM`, `UPDATE`, `DELETE`, `TRUNCATE`) | **0** |
| Total `INSERT INTO` occurrences, all dollar-quote depth | 4 — **all inside `SECURITY DEFINER` bodies**; top-level = 0 |
| `COMMENT ON` / `FORCE ROW LEVEL SECURITY` | 0 / 0 (matches U-14) |
| Env-var-style strings | 6 hits, all **names** (`insforge_storage` enum label, `INSFORGE_SERVICE_ROLE_KEY` in prose) — no values |

The dollar-quote depth scan is the decisive one: the base package contains **no DML at all outside
function bodies**, so it is structurally incapable of carrying user records. This independently
corroborates `migrations/README.md` L13 and U-14's "No data `INSERT`s and no user rows", and U-8's
"0 references to any password column" (measured: 0 occurrences of the string `password`).

---

## 15. Item 14 — Accuracy of documented assumptions: **FAIL**

Most of the register survived adversarial re-measurement. **Verified accurate:** U-1's 22 policies /
10 functions (8 in `0005` + `is_admin` + `is_vendor`); U-7's 45-not-46 and its `14-roles.json` claim that
`service_role` does not exist on the source project (the 16 roles are `anon, authenticated, pg_*, postgres,
project_admin`); U-8's 11 users / 5 NULL passwords; U-9's 11-vs-12 revoke story and its `handle_new_user`
mechanism; U-13's four excluded `auth.*` triggers and 0 executable `system.` references; U-14's 215
columns, 660 rows across 12 non-empty tables of 20, and 82 storage objects; the trigger census 12 = 7
emitted (name-for-name identical to `30-app-triggers.sql`'s `ON public.` lines) + 1 deferred + 4 excluded;
`0004` L103-109's own "10 of these reference auth.users"; `9004`'s expected counts (20/215/103/80/2/45/2/
20 pkey) all match this audit's measurements.

Four documentation defects were found:

### D-1 (MATERIAL) — `supabase/deferred/README.md` L38
The execution-order diagram labels the base sequence:

> `0001 .. 0009            (supabase/migrations/)      base schema, self-contained, no auth.* contact`

This is false. `0004_constraints_and_indexes.sql` contains **10 executable foreign keys to
`auth.users(id)`**, and the base package contains **35 executable `auth.uid()` call sites**. Measured in
§9. The correct claim is "no `auth.*` **DDL or trigger** contact" — which is what the surrounding text is
arguing — but as written it tells a reader the base apply never touches the `auth` schema.

### D-2 (MATERIAL) — `supabase/migrations/README.md` L45
> `../deferred/9001` is the only file that touches `auth.users`.

Contradicted by the same 10 foreign keys. The sentence is defensible only if scoped to *trigger
creation on* `auth.users`; unqualified, it is wrong, and it appears in the apply-order section a person
reads immediately before applying the base sequence.

### D-3 (GAP) — `supabase/migrations/UNRESOLVED-ITEMS.md`
The canonical blocker register never states that a **base** migration depends on the `auth` schema. U-1's
"What depends on it" table lists policies and functions only; no item covers the 10 `REFERENCES
auth.users` foreign keys (write to `auth.users` privileges, `auth.users.id` uniqueness, and whether
Supabase permits customer-owned FKs into `auth` at all). The dependency *is* disclosed inline at `0004`
L104-109, but that comment tags itself "(U-1)", pointing at an entry that does not mention it. So the
single most likely place an operator looks — the register — understates a hard prerequisite of step 4.

Combined impact: D-1 + D-2 + D-3 could lead an operator to conclude the base sequence is
auth-independent, then apply it to a project where the migration role lacks `auth`-schema rights, and
have `0004` abort at the first FK with a permission or `auth.users`-resolution error. The failure is
loud and non-destructive, and 0004 is replayable, so it is a documentation defect rather than a
correctness defect — but item 14 asks whether assumptions are *accurately documented*, and these are not.

### A-3 (MINOR) — `supabase/migrations/README.md` L77 (N1)
Claims `SET search_path TO public, pg_temp` is pinned "per file"; `0001` omits it (measured in §2).
No execution consequence (0001's statements are schema-qualified), but the claim is not exactly true.

All four are prose in `.md` files that are never executed. **No `.sql` file was modified during this
audit**, per the safety constraint, so the corrections are listed as required follow-ups rather than
applied.

---

## 16. Additional review — static applicability to an empty Supabase project

**Scope statement.** This section is pure static dependency analysis. Nothing below asserts that the
package *was* applied, *would* apply cleanly, or behaves correctly at runtime. No database was contacted
and no statement was executed.

### 16.1 Internal graph: closed and forward-reference-free

Within the package, every object reference resolves to an object created by the same or an earlier file:

| Consumer | Needs | Provided by | Verified |
|---|---|---|---|
| 0003 L83 | `download_provider`, `download_source_status` | 0001 (8 + 3 labels) | ✓ labels counted |
| 0003 L32/L35 | `nextval` sequences, IMMUTABLE `analytics_dhaka_day` | 0003 L27-28, 0002 L24-27 | ✓ |
| 0004 (28 FKs) | 20 primary keys | 0004 §4.1, emitted first (P×20 → U×13 → C×42 → F×28) | ✓ 4 clean blocks |
| 0004 (33 skipped) | constraint-backed indexes must not be re-created | skipped, all 33 identified as constraint names | ✓ |
| 0006 (2 views) | `software_releases`, `products`, `vendors` | 0003 | ✓ (`FROM`/`JOIN` targets are base tables only) |
| 0007 (7 triggers) | 7 trigger functions | 0003 §3.2 / 0005 — `undefined_in_base=0` | ✓ name-for-name against `30-app-triggers.sql` |
| 0008 (45 policies) | RLS enabled first, `is_admin()`, `auth.uid()` | same file; 0003 §3.2; platform | ✓ order_violations=0 |
| 0009 (156+11+2) | 20 functions, 20 tables, 2 views, 2 sequences, `anon`/`authenticated` | 0002/0003/0005/0006 + platform | ✓ unresolved=0 |

No ordering cycle, no forward reference, no dangling name, and nothing in `0001`–`0009` depends on a
deferred file (§12). **Statically, the base sequence is applicable in the sense that its own dependency
graph is satisfiable.**

### 16.2 External (platform) requirements — 9 items, none statically closable

| ID | Requirement | Where | Expected on standard Supabase | Classification |
|---|---|---|---|---|
| **R1** | Roles `anon` and `authenticated` must exist before 0009 | 156 GRANT targets (anon 71 / authenticated 85) | Yes — created by the platform, not by a migration. Fails on vanilla PostgreSQL. | **REQUIRES RUNTIME VERIFICATION** |
| **R2** | `service_role` gets **zero** grants in the package | none | InsForge has no `service_role` (U-7), so this is faithful replication; Supabase **does** have it. Service-key REST writes then rely entirely on the project's default privileges. | **REQUIRES RUNTIME VERIFICATION** |
| **R3** | `auth.users` must exist, `id` must be unique/PK, and the applying role must hold `REFERENCES` on it | 0004, 10 FKs (1 CASCADE, 3 RESTRICT, 4 SET NULL, 2 on `membership_payments`) | Present on Supabase; cross-schema FK permission for a customer role is not determinable offline. Disclosed inline at 0004 L104-109; missing from the register (D-3). | **REQUIRES RUNTIME VERIFICATION** |
| **R4** | `auth.uid()` must exist **and** be semantically equivalent to InsForge's | 35 call sites: 22 policies, 10 functions, guard step 1 | Exists; equivalence unproven (U-1 OPEN). Failure direction is fail-closed (policies return nothing). | **REQUIRES RUNTIME VERIFICATION** |
| **R5** | `CREATE EXTENSION pgcrypto / vector **WITH SCHEMA public**` must be permitted | 0001 L19 (`pgcrypto`), L20 (`vector`) | Supabase convention places extensions in schema `extensions`; availability, version and non-superuser permission for a `public` install cannot be checked statically. `gen_random_uuid()` defaults in 0003 and `verify_manual_payment` depend on pgcrypto resolving in `public` under the pinned search_path. | **REQUIRES RUNTIME VERIFICATION** |
| **R6** | The 8 + 3 enum labels must equal the live set | 0001 → used by 0003 L83, `0004` CHECKs, `0005` `RETURNS TABLE` | Taken from a tracked repo migration, not from the catalog (`03-columns.json` has no `udt_name`; `25-full-schema-export.sql` emits 0 `CREATE TYPE`). U-2 OPEN; reconcile against live `pg_enum` first. | **REQUIRES RUNTIME VERIFICATION** |
| **R7** | `USAGE`/`SELECT` on the two analytics sequences for `anon`/`authenticated` | 0009 L167-168, deliberately **commented** | If the project grants no default sequence privileges, analytics INSERTs fail. U-5 OPEN. | **REQUIRES RUNTIME VERIFICATION** |
| **R8** | Project `ALTER DEFAULT PRIVILEGES` may re-grant EXECUTE after §9.4 revokes | 0009 §9.4; `pg_default_acl` never exported | Supabase commonly does grant EXECUTE to `anon`/`authenticated`/`service_role` by default. U-10 OPEN; mitigation (revokes last in file order) is already in place. | **REQUIRES RUNTIME VERIFICATION** |
| **R9** | Applying role must own or be able to create/alter all of `public` and set table-level privileges | all files | Depends on whether the package is applied as `postgres`, via the dashboard, or via the CLI after `supabase init`/`link` (neither exists yet — no `config.toml`). | **REQUIRES RUNTIME VERIFICATION** |

### 16.3 Explicitly not a problem

- No dependency on `storage.*`, `net`/`http`, `dblink`, `system.*`, `project_admin`, or the three dormant
  edge functions (measured 0 executable references in §9).
- No `ALTER DEFAULT PRIVILEGES` statement of its own, so the package adds no new default-grant behaviour.
- No data, so applying it cannot violate a CHECK/FK against un-migrated rows.
- The four InsForge `auth.config`/`auth.oauth_configs`-style triggers are excluded, which removes the only
  references to objects that definitely do not exist on Supabase.

### 16.4 Verdict on static applicability

The base sequence `0001`–`0009` is **internally complete, self-contained and correctly ordered** with
zero unresolved internal references. It cannot be certified *applicable* to an empty Supabase project by
static analysis alone: 9 requirements (R1–R9) are properties of the target platform, and 4 of them (R3,
R4, R5, R6) can plausibly abort or silently change behaviour at apply time. That is the expected shape
of a cross-platform schema port and is precisely what a controlled test on a throwaway project exists to
settle. **Classification: REQUIRES RUNTIME VERIFICATION — proceed to a controlled test.**

---

## 17. Consolidated findings

### FAIL (1)

| ID | Severity | Finding | Required action |
|---|---|---|---|
| **D-1 + D-2 + D-3** | Medium (docs only) | Two README sentences assert the base sequence has no `auth.*` / no `auth.users` contact, and the blocker register omits the 10 `REFERENCES auth.users(id)` foreign keys in `0004` — contradicted by measurement (10 executable FKs, 35 `auth.uid()` sites). | Re-word `deferred/README.md` L38 and `migrations/README.md` L45 to say "no `auth.*` DDL or trigger"; add a register entry (or extend U-1) for the base-sequence `auth.users` FK dependency. Not done here: Phase 3.3 forbids file modification. |

### REQUIRES RUNTIME VERIFICATION (9 + 1)

`R1` anon/authenticated roles · `R2` service_role has no grants · `R3` `auth.users` FK rights ·
`R4` `auth.uid()` equivalence (U-1) · `R5` extension schema placement · `R6` enum label sets (U-2) ·
`R7` sequence USAGE (U-5) · `R8` default-privilege re-exposure (U-10) · `R9` applying-role authority —
plus the fail-closed egress-logging consequence in §13(2).

### Advisory (3)

| ID | Item | Note |
|---|---|---|
| **A-1** | 10 | `9001`'s gate is procedural; no in-file assertion prevents early application. |
| **A-2** | 9 | `9004` L12/L25 label `functions=21`, which is only true after `9001`; the README runs `9004` first, where 20 is correct. |
| **A-3** | 1 | `0001` omits the `SET search_path` pin that N1 says every file carries (harmless). |

### Method self-disclosure (probe errors found and corrected during this audit)

All were defects of my own measurement, not of the package; each was re-run before the figure was used:

1. `08-functions-app.json` / `02`–`05` / `11` are **wrapper** objects (`rows`, `rowCount`, `fields`); an
   early pass indexed the wrapper and produced a false `catlen=0` → false "is_admin IDENTICAL=True", and a
   false `triggers_rows=1` (real value 43 raw rows; the curated `30-app-triggers.sql` holds 12).
2. `\Q…\E` is not .NET regex syntax → a false `mismatched=20 / not_found=10`.
3. Comparing emitted text **including** the statement-terminating `;` against `pg_get_functiondef` output
   (which has none) → a false "all 20 mismatched". After both fixes the true result is
   `compared=20 mismatched=1`.
4. Per-table column extraction split on `", "` without trimming → a false 20-table diff, while the
   totals already agreed at 215 = 215.
5. `[regex]::Matches($x,'…')` written as `('…')::Matches($x)` → a false `policy_tables=0 base_tables=0`.
6. A restricted file search (`-Include` over `app,components,lib,src,apps`) returned 174 files and would
   have wrongly reported "2 application UUID files"; a full-tree scan over 4 292 files gave the correct 3,
   confirming the README.
7. PowerShell parsing errors (`$wc=@0`, `$_ .withCheck`, `-replace` with three operands, `\n` in a
   command string) aborted four probes; each was re-issued with a single-line `-join` form.

---

## 18. Final recommendation

## **READY FOR CONTROLLED SUPABASE TEST**

Basis:

1. **The 13 structural criteria all PASS.** Object census reconciles at content level, not just counts:
   20 tables, 215/215 columns per table, 103/103 constraints with byte-matching definitions in a clean
   PK→U→C→F blocking, 47 indexes with 0 definition drift and all 33 omissions positively explained,
   20 functions with 19 byte-identical to production, 2 generated columns verbatim, 45 of 46 policies
   with 0 invented and exactly 1 deliberate quarantine.
2. **Security did not regress.** The admin UUID exists in exactly 3 package occurrences, all identical,
   0 variants; the only changed body is strictly fail-closed; `WITH CHECK (true)` count is 0; no anonymous
   write path exists; the base package contains 0 DML outside function bodies and 0 secrets/PII.
3. **The Phase 3.1 findings are all verifiably closed** — F-1 (structural directory separation, `^9`
   count 0), F-2 (0 executable `handle_new_user` refs in base), F-3 (real enum type names present on
   disk), F-4 (helpers placed after `profiles` in the same file), F-5 (`DROP TRIGGER IF EXISTS` present,
   probes are SELECT-only), F-6 (`SET ROLE`-style claims converted to HTTP instructions).
4. **Everything still unknown is inherently runtime.** R1–R9 are target-platform properties that no
   amount of further static reading can settle; continuing to audit instead of testing would produce no
   new information.
5. **The one FAIL is prose.** D-1/D-2/D-3 misstate a dependency that the SQL itself discloses correctly
   at `0004` L104-109, and they are corrected by editing two sentences plus one register entry.

Conditions on the controlled test (all non-destructive, none of which this audit performed):

- Use a **fresh, throwaway Supabase project**; never the production one. There is currently no
  `supabase/config.toml`, so nothing can be pushed accidentally — do not create one to make the test
  easier unless the test is the CLI path itself.
- Apply `0001`–`0009` strictly in order, one file per session, so a failure is attributable.
- Before applying, capture the three platform facts the package cannot know: live `pg_enum` labels for
  `download_provider` / `download_source_status` (U-2 / R6), `pg_default_acl` for schema `public`
  (U-10 / R8), and whether the applying role can reference `auth.users` (R3 / D-3).
- Stop at `9001`. Apply nothing from `supabase/deferred/` except the read-only probes `9003`/`9004`, and
  run `9003`'s anon/authenticated sections **over HTTP with each key** — a migration-role run proves
  nothing (U-1, U-4, U-6 remain OPEN until it does).
- Record results against `UNRESOLVED-ITEMS.md`; do not close an item without evidence, and do not move
  any file from `../deferred/` back into `supabase/migrations/`.

**Do not** treat this recommendation as a compatibility certificate. Nothing in this package has been
executed against any database in Phase 1.5, 3, 3.1, 3.2 or 3.3, and this audit explicitly claims no
runtime result.

---

*End of Phase 3.3 audit. No further action taken.*
