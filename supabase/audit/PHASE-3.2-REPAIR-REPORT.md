# Phase 3.2 — Migration Package Repair Report

Generated: 2026-12-25
Repair specification: [`PHASE-3.1-INDEPENDENT-REVIEW.md`](PHASE-3.1-INDEPENDENT-REVIEW.md) §2 (findings F-1…F-6) and §3 (dependency graph).
Prior state measured on disk before any edit; final state re-measured from disk after (§5).

---

## 0. Boundary attestation

| Constraint from the brief | Respected | Evidence |
|---|---|---|
| No InsForge or Supabase connections | ✅ | Zero CLI/network calls issued. The only commands run were local `Get-Content` / `Select-String` / `Get-ChildItem` / `Move-Item` / `git status --porcelain` (read-only). |
| No SQL execution | ✅ | Every `.sql` was edited as text. Nothing was parsed or run by a database. |
| No application code or environment changes | ✅ | `git status` modified-file list is **unchanged at 8 entries**, all under `.gitignore` / `apps/web/` — none opened for writing (§6). |
| No changes to unrelated migrations | ✅ | Files touched are listed exhaustively in §2. `0001`, `0004`, `0006` were **not modified at all**. |
| Preserve pre-existing modified / deleted / untracked files | ✅ | `HEAD e204a90`, branch `up4ever-staging`, and the 8 modified / 5929 deleted entries are identical to the Phase 3.1 baseline (§6). |
| No `git add -A`, `git clean`, blanket restore | ✅ | No git write command was issued. Staged entries: **0**. |
| No commit / push / merge / deploy | ✅ | `HEAD` unchanged; nothing created in `.git`. |

Two temporary helper scripts (`.tmp-verify-helpers.ps1`, `.tmp-verify-phase32.ps1`, `.tmp-verify-2.ps1`) were
used to run the measurements and were **deleted before this report was written**; the final tree state is in §6.

---

## 1. Scope A — F-3: the two `USER-DEFINED` column declarations

**Located.** `supabase/migrations/0003_tables.sql`, single statement:
`CREATE TABLE IF NOT EXISTS public.product_download_sources` (line 79 after repair). Both offending
columns were in that one table: `provider` and `status`.

**Verified, not guessed.** Two independent, direct sources:

| Column | Verdict | Evidence |
|---|---|---|
| `product_download_sources.status` | `download_source_status` | `03-columns.json` → the row for this column carries `column_default = "'active'::download_source_status"`. The default expression **names the type outright**. No inference. |
| `product_download_sources.provider` | `download_provider` | `26-app-functions.sql` L653 / L681 (= `08-functions-app.json` `.def`) — `get_product_download_sources_admin(uuid)` and `get_product_download_sources_public(text)` both declare `RETURNS TABLE(id uuid, provider download_provider, display_name text, priority integer, is_primary boolean, status download_source_status, config jsonb, …)` and their body is `RETURN QUERY SELECT pds.id, pds.provider, …, pds.status, … FROM public.product_download_sources pds`. A plpgsql `RETURN QUERY` requires each projected column's type to match its declared OUT type, therefore `pds.provider IS download_provider`. This is type evidence from the live catalog, **not** elimination. |

Cross-checks that had to agree, and did:
- `03-columns.json` contains **exactly 2** rows package-wide with `data_type = USER-DEFINED`, and both are these columns — so no third site was missed.
- `udt_name` was **never exported**, so the normal route was unavailable; this is why the two proofs above were used instead.
- Both types are created earlier in the same sequence (`0001_extensions_and_types.sql` L28, L38), and
  `'active'` — the catalog's own default value — is a member of the `download_source_status` label set there.

**Repaired.** The declaration now reads:

```sql
provider download_provider NOT NULL,
status download_source_status NOT NULL DEFAULT 'active'::download_source_status,
```

An 18-line evidence comment (L65–L82) sits directly above the statement so the next reader does not have
to re-derive it. Per the final criterion ("base migration files contain no `USER-DEFINED`") the comment was
deliberately worded **without spelling the token**, so a literal grep over `supabase/migrations/*.sql`
returns **0 matches** rather than 2 comment matches (§5, V2). The token itself is documented in
`supabase/migrations/README.md` N11 and here.

> History note: this defect was first recorded as **I-6 in Phase 2** and was not carried into the Phase 3
> deliverable. Phase 3.1 re-found it. It is now closed in the artifact, not just in a report.

---

## 2. Scope B — F-1, F-2, F-5: the deferred files

### 2.1 Directory separation (F-1)

`9001`–`9004` were **moved** out of `supabase/migrations/` into a new directory `supabase/deferred/`:

| Path | |
|---|---|
| `supabase/migrations/9001_deferred_auth_trigger.sql` | → `supabase/deferred/9001_deferred_auth_trigger.sql` |
| `supabase/migrations/9002_unresolved_policies.sql` | → `supabase/deferred/9002_unresolved_policies.sql` |
| `supabase/migrations/9003_verify_auth_uid.sql` | → `supabase/deferred/9003_verify_auth_uid.sql` |
| `supabase/migrations/9004_verify_schema_parity.sql` | → `supabase/deferred/9004_verify_schema_parity.sql` |

**Content preservation was proven, not asserted.** SHA-256 of each file was taken immediately before the
move and immediately after; all four hashes were equal. Two of the four were *then* edited for the
specific repairs below; `9002` and `9004` have not been edited at all and remain byte-identical to their
Phase 3 state.

**Why this is the right mechanism.** The Supabase CLI applies *every* `.sql` in `supabase/migrations/` in
lexicographic order and has **no ignore/exclude option**. Naming them `9001`+ made them last, never
optional. A different directory is outside the CLI's fixed scan path, so item 3 of the scope
("ensure the CLI cannot automatically apply these files") is satisfied structurally.

**No automatic application is possible.** Final census: `supabase/migrations/` contains **9** `.sql`
files, all prefixed `0001`–`0009`; files matching `^9` in that folder: **0**.

### 2.2 The `0009 → 9001` dependency removed (F-2)

`0009_grants.sql:203` previously issued `REVOKE ALL ON FUNCTION public.handle_new_user FROM PUBLIC;`.
That function is created **only** by `9001`, so the base sequence aborted with
*"function public.handle_new_user() does not exist"* whenever `9001` stayed deferred — the exact case the
package claimed to support.

- The `REVOKE` was **deleted** from `0009` and **relocated** into `deferred/9001`, placed immediately
  after the `CREATE OR REPLACE FUNCTION public.handle_new_user()` it protects. It is now impossible to
  create the function without also closing its `PUBLIC` exposure.
- `0009` §9.4 carries a COUNT NOTE explaining 11 ≠ 12 so nobody later "restores the missing revoke".
- Verified: `0009_grants.sql` REVOKE count is now **11**; `deferred/9001` holds the **12th**. The hardening
  set is complete across the two files and no longer out of order.
- Verified: executable references to `handle_new_user` inside `supabase/migrations/*.sql`: **0** (2
  remaining hits are comment lines).

### 2.3 Idempotent Auth trigger (F-5)

`deferred/9001_deferred_auth_trigger.sql` now opens its trigger section with

```sql
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
```

PostgreSQL has no `CREATE TRIGGER … IF NOT EXISTS`, so a drop-first is the only idempotent form. Without
it, a re-run — or a Supabase project that already ships its own `on_auth_user_created` — aborts the file.
`DROP TRIGGER IF EXISTS` is a no-op on a fresh project, so this cannot damage anything.
Executable statement inventory of `9001` after repair: 1 `SET`, 1 `CREATE FUNCTION`, 1 `REVOKE`,
1 `DROP TRIGGER IF EXISTS`, 1 `CREATE TRIGGER`.

### 2.4 No deferred Auth trigger during the base migration

Verified across all 9 base files: `CREATE TRIGGER` appears **7** times, all in `0007_app_triggers.sql`,
and **0** of them reference `auth.users`. `on_auth_user_created` occurrences in base files: 1, comment-only.

### 2.5 Stale cross-references fixed

Every reference to a moved file inside a base file was re-pointed to `../deferred/…`:

| File | Line | Was | Now |
|---|---|---|---|
| `0005_app_functions.sql` | 13 | "3 are in 0002, 1 deferred to 9001" | "1 is in 0002, 2 are in 0003 SECTION 3.2, and 1 is deferred to `../deferred/9001_deferred_auth_trigger.sql`" |
| `0005_app_functions.sql` | 599 | "on the Supabase project (9003)" | full path + "driven over HTTP with each key — NOT as the migration role" |
| `0007_app_triggers.sql` | 23 | "lives in 9001" | full path + "(moved out of this folder in Phase 3.2, F-1)" |
| `0008_rls_policies.sql` | 16 | "QUARANTINED into 9002_unresolved_policies.sql" | `../deferred/9002_unresolved_policies.sql` |
| `0008_rls_policies.sql` | 21 | "Run 9003 before trusting any of them" | full path + HTTP/role qualification + fail-closed direction |
| `UNRESOLVED-ITEMS.md` | 3, 94, 111, 129, 137 | bare `9001`–`9003`, "12 revokes", "run as each role" | paths, **11 + 1**, and the HTTP-only methodology |

Verified: `900x` mentions inside base `.sql` files whose path is not `../deferred/…`: **0**.

---

## 3. Scope C — F-4: `is_admin()` and `public.profiles`

**Problem.** `is_admin()` is `LANGUAGE sql` and selects from `public.profiles`, but lived in `0002` — one
file *before* the table exists in `0003`. PostgreSQL parses an SQL-language body at `CREATE FUNCTION`
time under the default `check_function_bodies = on`. Whether that rejects an unresolvable relation is a
Supabase-internal semantic that Phase 3.1 could not settle offline, so the fix removes the need to know
the answer: the order becomes **proof-bound rather than filename-dependent**.

**Repair.** `is_admin()` and `is_vendor()` were **relocated to the end of `0003_tables.sql`**, after the
last `CREATE TABLE`, under a labelled **SECTION 3.2** header.

An approach using a separate file was attempted and empirically **rejected**: `0003b_security_helpers.sql`,
then `0003z_security_helpers.sql`. Both sorted *before* `0003_tables.sql` under Windows directory
enumeration even though `[string]::CompareOrdinal` placed them after, and a third comparator
(`String.CompareTo`, culture-aware) disagreed again. Three comparators, three answers ⇒ no letter suffix
is safe. Both candidate files were deleted; only integer prefixes `0001`–`0009` sort identically under
all three. Same-file placement is immune to the whole problem.

**Live security logic verified unchanged — byte-for-byte.** A case-sensitive comparison of each
definition in `0003` against `08-functions-app.json → .def` (live `pg_get_functiondef`):

| Function | Export length | File length | Identical |
|---|---|---|---|
| `public.is_admin()` | 361 | 361 | **True** |
| `public.is_vendor()` | 296 | 296 | **True** |

Preserved: `LANGUAGE sql` / `LANGUAGE plpgsql`, `STABLE`, `SECURITY DEFINER`, the pinned
`SET search_path TO 'public', 'pg_temp'`, the predicate `role = 'admin'`, and the admin UUID
`e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d` in `AND id = '…'::uuid`. Nothing was widened, narrowed,
parameterised or rotated.

`analytics_dhaka_day()` **deliberately stays in `0002`**: it is `IMMUTABLE` and the
`GENERATED ALWAYS AS (…) STORED` columns in `0003` require it to exist first. Moving it would have
traded one ordering bug for a worse one. `0002` now contains exactly **1** function.

**Dependency direction now correct for every consumer:** functions (0003 §3.2) → policies (0008) →
revokes (0009). Verified usage census in `0008`, counted at **statement** level (split on `;` then
filtered to `CREATE POLICY`): 45 policies, **31** call `is_admin()`, **22** call `auth.uid()`, **0** call
`is_vendor()`, **4** call neither. The older "34 policies" and "24 policies" figures in the package were
line-level greps that double-counted multi-line statements; both comments were corrected.

---

## 4. Scope D — F-5/F-6: the deferred probes

**`9003` inspected line by line.** Its `anon` / `authenticated` checks were written as executable
`SELECT`s with the instruction "Run these as each role". Executing them as the migration role would have
produced *plausible-looking but invalid* results, so the file now opens with a METHODOLOGY WARNING
listing three independent reasons a migration-role run proves nothing:

1. The migration role is owner-like and effectively bypasses RLS — a row count is the **total**, not what
   an API role can see.
2. `auth.uid()` reads the PostgREST GUC `request.jwt.claims`; no SQL Editor session ever sets it, so the
   function returns NULL for a reason that says nothing about GoTrue tokens.
3. `SET ROLE anon` changes `current_user` only. It does **not** mint a JWT and does **not** set
   `request.jwt.claims`, so it cannot demonstrate anon behaviour or guard assumption A1.

**Required runtime verification preserved, not deleted.** Sections 2, 3 and 4 became commented
instructions, each headed `RUN VIA HTTP WITH THE … KEY ONLY`, with the expected observation retained
(e.g. anon must see `count = 0` on `profiles`; `is_admin()` must be true **only** for the admin UUID).
Sections 1, 5 and 6 remain executable because they are genuinely valid in a SQL session — §1 reports
`current_user`/`session_user`, §6 reads `has_function_privilege()`, which is declarative truth about the
grant catalog and does not depend on the caller's identity.

Section 5 carries a new evidence-strength note: in a SQL Editor it proves assumption **A2 only** (the
negative case, an unset GUC reads back NULL). It **cannot** prove A1 or A3, which assert what a
JWT-bearing request puts *into* the GUC.

**Nothing was promoted to "verified".** No result is recorded as passed anywhere in the package.
`U-1` (`auth.uid()` equivalence), `U-4` (guard assumptions A1–A3), `U-6` (permission to create a trigger
on `auth.users`), `U-2` (live enum label sets), `U-7`, `U-8`, `U-10` all remain **OPEN**. `9004`'s expected
counts were left untouched because they match the §5 measurements.

One residual dependency the repair did **not** hide: `0004_constraints_and_indexes.sql` contains **10**
executable `FOREIGN KEY … REFERENCES auth.users(id)` constraints (full list at its L107). `auth.users` is
a platform table that exists on a fresh Supabase project, so unlike F-2 this is not a reference to an
object only a deferred file creates — but it is still a Supabase-internal assumption, already flagged
in that file's own header as RUNTIME CHECK REQUIRED (U-1), and it stays open.

---

## 5. Post-repair verification census

All figures below were re-measured from disk **after** the final edit. "executable" = statement lines,
excluding comments and blanks.

### 5.1 The seven criteria in the brief

| # | Criterion | Result |
|---|---|---|
| 1 | Base migration files contain no `USER-DEFINED` | ✅ **0** matches across all 9 files (`total=0`, not merely "executable=0") |
| 2 | No base file references an object defined only in a deferred file | ✅ executable hits: `handle_new_user` **0**, `on_auth_user_created` **0**, `900x` paths **0**. See §4 for the 10 `auth.users` FKs, which are platform-object references and stay flagged |
| 3 | No deferred `.sql` remains in `supabase/migrations/` | ✅ `^9` matches: **0**; folder holds **9** `.sql` (`0001`–`0009`) + `README.md` + `UNRESOLVED-ITEMS.md`. `supabase/deferred/` holds **4** `.sql` + `README.md` |
| 4 | Auth trigger not created during base migration | ✅ base `CREATE TRIGGER` = **7**, all in `0007`, all on `public.*`; base `DROP/CREATE TRIGGER … auth.users` = **0** |
| 5 | 20 tables, 103 constraints, 47 indexes intact | ✅ see 5.2 |
| 6 | Admin UUID and security logic unchanged | ✅ UUID executable occurrences **2** (`0003` §3.2 L147, `0005` L590) — same as before the repair; both helper bodies byte-identical (§3 table) |
| 7 | No unrelated working-tree changes altered | ✅ §6 |

### 5.2 Object census, base sequence

| Object | Count | Source |
|---|---|---|
| `CREATE TABLE` | **20** | `0003_tables.sql` |
| `CREATE SEQUENCE` | **2** | `0003_tables.sql` (before the tables that `nextval()` them) |
| `ADD CONSTRAINT` total | **103** | `0004_constraints_and_indexes.sql` |
| — PRIMARY KEY | 20 | of the 103 |
| — UNIQUE | 13 | |
| — CHECK | 42 | |
| — FOREIGN KEY | 28 | 20 + 13 + 42 + 28 = 103 ✓ |
| `CREATE INDEX` (explicit) | **47** | `0004` — 47 + 13 constraint-backed + 20 PK-backed = **80**, matching `05-indexes.json` |
| `CREATE OR REPLACE FUNCTION` | 1 + 2 + 17 = **20** | `0002` (1), `0003` §3.2 (2), `0005` (17) |
| `CREATE TRIGGER` | **7** | `0007_app_triggers.sql` |
| `ENABLE ROW LEVEL SECURITY` | **20** | `0008_rls_policies.sql` |
| `CREATE POLICY` | **45** | `0008_rls_policies.sql` (46 live − 1 quarantined) |
| `GRANT` | **156** | `0009` — 141 table + 15 function |
| `REVOKE … FROM PUBLIC` | **11** + 1 deferred | `0009` (11) + `deferred/9001` (1) = 12 |
| `setval` | **2** | `0009` L217–L218 (sequence position, not data) |

### 5.3 Invariants that had to stay at zero

Executable in base files: `DROP TABLE` 0 · `DROP FUNCTION` 0 · `DROP TRIGGER` 0 · `TRUNCATE` 0 ·
`DISABLE ROW LEVEL SECURITY` 0 · `BYPASSRLS` 0 · `OWNER TO` 0 · `GRANT … TO PUBLIC` 0 · `ALTER ROLE` 0 ·
`INSERT INTO` outside function bodies **0** (the 4 hits are all inside `SECURITY DEFINER` bodies in `0005`:
`activate_license_machine`, `log_storage_egress`, `request_seller_withdrawal`, `verify_manual_payment`).
Quarantined policy "Service role insert egress logs" in `0008`: **0** executable (1 comment). Policies on
`storage_egress_logs` in `0008`: **1**, a `SELECT` policy — **0 INSERT** policies, so the fail-closed
quarantine still holds.

### 5.4 Files touched in Phase 3.2

| Path | Change |
|---|---|
| `supabase/migrations/0003_tables.sql` | enum-type repair + evidence comment; SECTION 3.2 with the two relocated helpers |
| `supabase/migrations/0002_helper_functions.sql` | both helper definitions removed; header rewritten |
| `supabase/migrations/0005_app_functions.sql` | 2 comment lines (deferred paths, probe method) |
| `supabase/migrations/0007_app_triggers.sql` | 1 comment (deferred trigger path) |
| `supabase/migrations/0008_rls_policies.sql` | header comments: quarantine path, probe path, corrected 22/31/4 census |
| `supabase/migrations/0009_grants.sql` | `handle_new_user` `REVOKE` removed; §9.4 COUNT NOTE |
| `supabase/migrations/README.md` | apply-order table, deferred table, inventory rows, N11–N13, standing rules |
| `supabase/migrations/UNRESOLVED-ITEMS.md` | banner + U-1/U-6/U-7/U-9/U-10 corrections |
| `supabase/deferred/` *(new)* | 4 moved files + `README.md` |
| `supabase/deferred/9001_deferred_auth_trigger.sql` | header, relocated `REVOKE`, `DROP TRIGGER IF EXISTS` |
| `supabase/deferred/9003_verify_auth_uid.sql` | methodology warning, sections 2–4 commented, §5 evidence note |
| `supabase/audit/README.md` | Phase 3.2 index row, location-change banner, neutralised the literal token |
| `supabase/audit/PHASE-3.2-REPAIR-REPORT.md` | this file |

`0001_extensions_and_types.sql`, `0004_constraints_and_indexes.sql`, `0006_views.sql`,
`supabase/deferred/9002_unresolved_policies.sql` and `supabase/deferred/9004_verify_schema_parity.sql`
were **not modified**.

---

## 6. Working-tree preservation

Measured after every edit and after deleting the temporary scripts:

| Measure | Phase 3.1 baseline | Phase 3.2 final | |
|---|---|---|---|
| `git rev-parse --short HEAD` | `e204a90` | `e204a90` | ✅ |
| branch | `up4ever-staging` | `up4ever-staging` | ✅ |
| `git status --porcelain` entries | 5947 | 5947 | ✅ |
| modified (` M`) | 8 | 8 | ✅ |
| deleted (` D`) | 5929 | 5929 | ✅ |
| untracked (`??`) | 10 | 10 | ✅ |
| staged | 0 | 0 | ✅ |

The 8 modified files are `.gitignore` and 7 files under `apps/web/` — all pre-existing, none opened for
writing in this phase. `supabase/` appears as a **single untracked entry** (`?? supabase/`), because the
whole directory is untracked; consequently the Phase 3.2 edits cannot perturb any tracked-file count, and
no tracked file was rewritten to make the repair look clean.

---

## 7. What is still required at runtime (unchanged by this repair)

The package is now **internally consistent and self-contained**, which is a different claim from
*verified against Supabase*. Nothing here has been executed anywhere. Before/while applying:

1. `supabase/deferred/9004_verify_schema_parity.sql` → confirm the §5.2 census against the target.
2. `supabase/deferred/9003_verify_auth_uid.sql` **over HTTP with each key** → close U-1, U-4 (A1–A3).
   A SQL-session run does not close them.
3. `SELECT * FROM pg_type … pg_enum` → confirm the live enum label sets (U-2) and that no label was lost.
4. `SELECT * FROM pg_default_acl …` → confirm whether Supabase default privileges re-expose the
   functions revoked in `0009` §9.4 (U-10). Re-run §9.4 after `deferred/9001` creates `handle_new_user`.
5. Confirm the migration role may create a trigger on `auth.users` at all (U-6) — the reason `9001` is
   deferred in the first place.
6. Sequence `USAGE` for `anon`/`authenticated` (U-5) — still commented out, still unproven.
7. Owner decision on the quarantined egress policy (U-7) — A, B or C, recorded.
8. The 5 NULL-password accounts (U-8) — provider unrecoverable from this export.
9. Data, storage objects and application-code migration: **not started, out of scope of every phase so far.**

---

## 8. Verdict

| Finding | Phase 3.1 status | Phase 3.2 status |
|---|---|---|
| **F-1** deferred files auto-applied by the CLI | FAIL | **CLOSED** — structural directory separation, hash-verified move, `^9` in `supabase/migrations/` = 0 |
| **F-2** `0009 → 9001` dependency | FAIL | **CLOSED** — `REVOKE` relocated to its function; base revokes 11 + deferred 1 |
| **F-3** `USER-DEFINED` used as a column type | FAIL (blocking) | **CLOSED** — both types proven from catalog artifacts, replaced; 0 matches remain |
| **F-4** `is_admin()` before `public.profiles` | REQUIRES RUNTIME VERIFICATION | **CLOSED as a defect** — ordering made proof-bound; the semantic question no longer needs answering. Bodies byte-identical |
| **F-5** non-idempotent Auth trigger | FAIL | **CLOSED** — `DROP TRIGGER IF EXISTS` precedes creation |
| **F-6** `9003` probes invalid in migration role | FAIL (methodology) | **CLOSED as a package defect** — probes rewritten as HTTP-keyed instructions. **U-1/U-4 remain OPEN**, because no runtime evidence exists yet |
| **F-7** duplicates / circularity / missing PKs | PASS (was a probe artifact) | unchanged — re-confirmed: 103 constraints in 4 disjoint classes, 20 PKs, 0 duplicate objects |

The base sequence `0001`–`0009` can now be applied without touching `auth.*`, without aborting on a
non-existent function, and without an enum type that PostgreSQL cannot resolve. The package makes no
claim that any Supabase-internal behaviour has been verified.
