# PHASE 3.3.1 — DOCUMENTATION & CONFIGURATION FIX REPORT

**Follows:** [`PHASE-3.3-FINAL-AUDIT.md`](PHASE-3.3-FINAL-AUDIT.md) — the sole source of truth for this phase.
**Scope:** close audit findings **D-1**, **D-2**, **D-3** and caveat **A-3**. Nothing else was re-audited.
**Headline result:** 4 Markdown files changed, **0 SQL files changed**, package census unchanged, recommendation from Phase 3.3 stands.

---

## 1. Boundary attestation

| Prohibition (this phase) | Status | Evidence |
|---|---|---|
| Do not modify migrations `0002`–`0009` | **Honoured — no SQL touched at all** | Byte sizes identical to the Phase 3.3 record (§6.3) |
| Do not touch deferred SQL | **Honoured** | `9001` 4096 B, `9002` 3514 B, `9003` 5280 B, `9004` 3411 B — all unchanged |
| Do not run SQL / connect to Supabase | **Honoured** | All measurement was `Get-Content` / `Select-String` / `ConvertFrom-Json` on local files |
| Do not deploy, commit, push, merge, modify production | **Honoured** | No `git` write command issued; the one `git` call was read-only `status --porcelain -- supabase` |
| No blanket Git commands (`add -A`, `clean`, mass restore) | **Honoured** | None issued |
| Preserve existing user changes and unrelated files | **Honoured** | Edits were surgical `SearchReplace` on 4 files; no delete/rename/revert anywhere |

**A-3 outcome in one line:** `SET search_path` does **not** have to be pinned per file, so `0001` was left
alone and the *documentation* that claimed a per-file pin was corrected (§4).

---

## 2. Files changed

| File | Before | After | Delta |
|---|---|---|---|
| `supabase/migrations/README.md` | 9 577 B | 10 700 B | +1 123 B |
| `supabase/migrations/UNRESOLVED-ITEMS.md` | 17 235 B | 22 893 B | +5 658 B |
| `supabase/deferred/README.md` | 6 716 B | 8 114 B | +1 398 B |
| `supabase/audit/README.md` | (pre-size not recorded in Phase 3.3) | 12 451 B | +2 index rows |

No other file in the repository was written. `PHASE-3.3-FINAL-AUDIT.md` itself is unmodified (40 522 B,
660 lines) — historical records are not rewritten, per the convention already set in Phase 3.2.

---

## 3. Exact corrections

### C-1 · `deferred/README.md` L38 — **D-1 closed**

The claim that the base sequence has *"no `auth.*` contact"* was false.

```diff
-0001 .. 0009   (supabase/migrations/)   base schema, self-contained, no auth.* contact
+0001 .. 0009   (supabase/migrations/)   base schema; self-contained w.r.t. this folder
```

"Self-contained" is now scoped to *this folder* — which is what the ordering diagram actually needs to assert
(the base sequence resolves without any deferred file) — and L55 was rewritten to say `9001` is the only file
**in this folder** that touches `auth.*`. A new subsection, *"What 'self-contained' means here"*, carries the
measured `auth`-dependency table (§5) and states the consequence: applying `0001`–`0009` presumes
`auth.users` and cross-schema FK rights, which is **U-1b**, not a proven fact.

### C-2 · `migrations/README.md` L45 — **D-2 closed**

The claim *"`../deferred/9001` is the only file that touches `auth.users`"* was false; `0004` already
referenced it 10 times. Replaced with the distinction between **DDL against** `auth.users` (only `9001`) and
**references to** it (`0004` + every `auth.uid()` site), including the per-file counts, the referential-action
split, and an explicit "is **not** claimed as proven".

### C-3 · `migrations/README.md` N1 row — **A-3 closed as a documentation defect**

```diff
-The export mixes qualified and unqualified names; `SET search_path TO public, pg_temp` is also pinned per file
+The export mixes qualified and unqualified names. `SET search_path TO public, pg_temp` is pinned in
+**8 of the 9** files — all except `0001`, which does not need it: … (see §4) … no SQL changed
```

### C-4 · `UNRESOLVED-ITEMS.md` — **D-3 closed**

Added **`## U-1b. Base-sequence foreign keys into `auth.users` — RUNTIME VERIFY (OPEN)`** (L44-L98), containing:

- the **10-FK inventory** (line, table.column, constraint name, `ON DELETE` action) read out of `0004`;
- four **unknowns** that static analysis cannot settle: existence of `auth.users` at step 4, uniqueness of
  `auth.users.id`, whether the applying role may hold a FK *into* `auth` (**NOT ACCESSIBLE**, same class as
  U-6), and durability across Supabase Auth schema changes;
- the `profiles_id_fkey` **`ON DELETE CASCADE`** behavioural consequence for GoTrue-driven user deletion;
- a **recovery note**: `ALTER TABLE … ADD CONSTRAINT` has no `IF NOT EXISTS`, so `0004` is **not replay-safe**
  — apply step 4 statement by statement (new finding, §7);
- an explicit "**no runtime compatibility is claimed; this item stays OPEN**".

Cross-links were made bidirectional so **U-1 remains the single anchor**: U-1 gained a *"Related but distinct"*
pointer to U-1b and a note that `0004` L103-109's inline "(U-1)" tag should be read as "U-1 / U-1b"; the
Phase 3.2-style banner block gained a Phase 3.3.1 line; `deferred/README.md` L44's gate is now
`U-1, U-1b, U-4 CLOSED?`. **`0004` was not re-tagged** — editing its comment would have been an unnecessary
SQL change, and the register now resolves the pointer either way.

### C-5 Supporting edits (same defect family)

| Where | Edit |
|---|---|
| `migrations/README.md` apply-order row 4 | now reads `FK ×28 (10 of the FKs target auth.users(id), U-1b)` |
| `UNRESOLVED-ITEMS.md` U-1 scope note | "22 of 45 policies" is labelled a **direct-call** figure; the true blast radius is **41 of 45** (§5) |
| `audit/README.md` index | rows added for `PHASE-3.3-FINAL-AUDIT.md` and this report (the Phase 3.3 row was an index gap left by the previous phase) |

---

## 4. A-3 decision: does `SET search_path` have to be pinned per migration file?

**No.** Inspected `0001_extensions_and_types.sql` in full — it has exactly **4 executable statements**:

| Line | Statement |
|---|---|
| L19 | `CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;` |
| L20 | `CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;` |
| L28 | `CREATE TYPE public.download_provider AS ENUM (…8 labels…);` |
| L38 | `CREATE TYPE public.download_source_status AS ENUM (…3 labels…);` |

Reasoning:

1. **Every object name is already schema-qualified** (`public.` / `WITH SCHEMA public`). Nothing in the file
   resolves a name *through* `search_path`, so the setting cannot change what gets created.
2. **`CREATE EXTENSION … WITH SCHEMA public`** names the destination schema explicitly; PostgreSQL then runs
   the extension's own script under the search_path dictated by its control file (default `pg_catalog,
   pg_temp`), not the caller's. A session pin here is inert.
3. The enum labels are string literals; no operator or function lookup is involved.
4. The pin exists in the other eight files because **their source export mixes qualified and unqualified
   names** — a defect `0001` does not have. Measured: files `0002`–`0009` each carry
   `SET search_path TO public, pg_temp;` at **L11**; `0001` has none. So "8 of 9" is the true statement.

**Smallest safe correction = no SQL change.** Editing `0001` for uniformity would have bought zero behavioural
safety and would have invalidated the byte-level preservation proofs recorded in both Phase 3.2 and Phase 3.3
(`0001` = 2 499 B). The defect was the *claim*, so the *claim* was fixed, and the reasoning was written into
N1 so the sentence cannot be re-shortened to something false later.

---

## 5. Facts now documented (all re-measured from disk this phase)

Executable statements only; comment lines and `--`-prefixed lines excluded throughout.

| Claim now in the docs | Value | How measured |
|---|---|---|
| FKs `… REFERENCES auth.users(id)` in `0004` | **10** — L112, L114, L118, L119, L120, L126, L130, L131, L135, L137 | `Select-String 'REFERENCES auth\.users'` + per-line field extraction |
| Referential-action split | 4 `SET NULL`, 4 `RESTRICT`, 1 `CASCADE`, 1 `NO ACTION` | parsed `ON DELETE` clause per statement |
| `auth.uid()` call sites | **35** = `0003` 2 + `0005` 9 + `0008` 24 | regex count over comment-stripped text per file |
| Functions containing `auth.uid()` | `0003` 2 (`is_admin`, `is_vendor`), `0005` **8** | sequential scan tracking current `CREATE OR REPLACE FUNCTION public.<name>` |
| Policies containing `auth.uid()` | **22** of 45, with 24 occurrences (12 also call a helper, 2 call it twice) | statement-level parse of `CREATE POLICY "([^"]+)" ON … ;` |
| Policies depending on `auth.uid()` directly **or transitively** | **41** of 45; the 4 unaffected are all public `SELECT` | union of `auth.uid()` and `is_admin()/is_vendor()` per statement |
| DDL on an `auth` table in base | **0** (`CREATE/DROP TRIGGER … ON auth.` = 0 executable hits) | regex sweep of all 9 base files |
| `auth.users` outside base | 2 hits, both in `deferred/9001` L68-L69 | same sweep over `supabase/deferred/*.sql` |
| Files pinning `SET search_path` at head | **8 of 9**, all at L11; `0001` = 0 | per-file `^\s*SET\s+search_path\s` |
| DML outside function bodies | **0** (`INSERT INTO` / `UPDATE … SET` / `DELETE FROM` / `SELECT … INTO` / `TRUNCATE`), after stripping `$function$…$function$` bodies and comments | full-package regex |

---

## 6. Final verification results

### 6.1 README claims vs actual SQL

Every numeric claim introduced by this phase was re-derived from the SQL rather than copied from a report
(§5). The three false sentences are gone; a residual sweep for `pinned per file` / `only file that touches` /
`no auth.*` across `supabase/*.md`, `migrations/*.md`, `deferred/*.md`, `audit/*.md` returns **0 hits in live
documents**. It still matches inside `PHASE-2.5`, `PHASE-3.1`, `PHASE-3.2` and `PHASE-3.3` reports — left
deliberately; `audit/README.md` L76-79 already documents those as dated records.

### 6.2 U-1 / A-3 documentation consistency

- `U-1b` referenced **7×** across the three live documents; U-1 → U-1b and U-1b → U-1 both present.
- `0004`'s inline "(U-1)" tag now resolves to a register entry that exists.
- N1 now states 8-of-9 with the reason; A-3 has a written decision (§4) instead of an unexplained gap.
- `deferred/README.md` gate line, "self-contained" note and `9001` precondition text agree with each other.

### 6.3 Migration filenames, order, and package integrity

```
count=9   prefixes=1,2,3,4,5,6,7,8,9   strictlyAscending=True   contiguous_1_9=True   subletterFiles=0
0001_extensions_and_types.sql   2499 B | 0002_helper_functions.sql   2342 B | 0003_tables.sql  15775 B
0004_constraints_and_indexes.sql 21404 B | 0005_app_functions.sql  44249 B | 0006_views.sql    1818 B
0007_app_triggers.sql            2876 B | 0008_rls_policies.sql    10909 B | 0009_grants.sql  12961 B
```

All nine, together with the four `deferred/` SQL files, were then compared programmatically against the
Phase 3.3 recorded sizes (`Get-Item -LiteralPath`, expected-vs-actual dictionary):
**checked = 13, mismatches = 0** ⇒ no unintended SQL change anywhere in the package. Census re-confirmed
unchanged: 20 `CREATE TABLE`, 20 `CREATE OR REPLACE FUNCTION`, 45 `CREATE POLICY`, 43 `CREATE INDEX` + 4
`CREATE UNIQUE INDEX` = 47, 2 `CREATE OR REPLACE VIEW`, 2 `CREATE TYPE`, 2 `CREATE EXTENSION`,
2 `CREATE SEQUENCE`, 156 `GRANT`, 11 `REVOKE`, 0 `COMMENT ON`.

### 6.4 No deferred SQL moved into the base folder

`supabase/migrations/` contains 9 `.sql` + 2 `.md`. Executable hits inside it for `DROP TRIGGER`,
`handle_new_user`, `CREATE TRIGGER … ON auth.`, and the string `9001|9002|9003|9004`: **0, 0, 0, 0**.
`supabase/deferred/` still holds exactly `9001`–`9004` + `README.md`.

### 6.5 Working tree

`git status --porcelain -- supabase` → **`?? supabase/`**. The entire `supabase/` tree is **untracked**, so git
shows no modifications and offers no diff-based protection here; the authoritative no-change proof for the SQL
is therefore the byte-size comparison in §6.3. No file was deleted, renamed or reverted by this phase.

---

## 7. Newly surfaced during this phase (disclosed, not requested)

1. **`0004` is not replay-safe.** No `IF NOT EXISTS` form exists for `ADD CONSTRAINT`, so a mid-file abort —
   most plausibly a denied cross-schema FK right — leaves a file that cannot simply be re-run. Documented in
   U-1b with instruction to apply step 4 statement by statement.
2. **`profiles_id_fkey` is `ON DELETE CASCADE`.** Deleting an Auth user deletes their profile row. Faithful to
   InsForge and deliberately preserved, but it couples the base schema to GoTrue deletion behaviour.
   Documented; no decision taken.
3. **U-1's exposure is 41/45 policies, not 22/45.** The prior figure counted direct `auth.uid()` calls only and
   missed the `is_admin()` / `is_vendor()` indirection. Documented as a scope note.
4. **Index/README rows previously unindexed.** Phase 3.3's own report was missing from `audit/README.md`; added.

None of these change the Phase 3.3 recommendation; each makes an already-open item more precise.

---

## 8. Method self-disclosure (errors made and corrected in this phase)

1. My first policy scan used `CREATE POLICY ([a-z_0-9]+) ON` and returned **0** policies. Cause: emitted policy
   names are double-quoted and contain spaces (`CREATE POLICY "Allow admin read on analytics_page_views" ON …`).
   Fixed to `CREATE POLICY "([^"]+)" ON … ;` → 45 statements, 22 with `auth.uid()`.
2. A naive count over *all* lines of `0008` gave 28 `auth.uid()` occurrences; the executable-only count is 24.
   The 4-line difference is comment text at L18, L20, L23, L24. Both figures were reconciled before anything
   was written down, so no wrong number reached a document.
3. A `foreach`-statement piped to `Out-String` is a PowerShell parse error ("empty pipe element"); re-run
   through `ForEach-Object`.
4. **My own edit introduced a meaning-reversing typo** — N1 read "all except `0001`, which needs it". Caught on
   review of the returned diff and corrected to "which does not need it" in the same session. Worth recording
   because it is exactly the class of defect this phase exists to fix.
5. **A first integrity probe reported `mismatches=13` — a false alarm from my own script**, not from the package:
   `Get-ChildItem -Path a\ b\ -Filter x` passed a second path positionally and threw "positional parameter
cannot be found", so every lookup returned size 0. Re-run with `Get-Item -LiteralPath` per file gave
   **0 mismatches** (§6.3). Disclosed because a naive reading of that output would have looked like I had
   corrupted all 13 SQL files.

---

## 9. Remaining unresolved issues

| Item | Status after this phase |
|---|---|
| **U-1** `auth.uid()` semantics | **OPEN** — unchanged; runtime-only |
| **U-1b** `auth.users` FK dependency (10) | **NEW / OPEN** — now registered; runtime-only |
| **U-2** enum label sets | OPEN — unchanged |
| **U-3** extensions not ported | OPEN — unchanged |
| **U-4** three Supabase-internal assumptions in the guard | OPEN — unchanged |
| **U-5** sequence privileges | OPEN — unchanged |
| **U-6** Auth trigger compatibility (`9001`) | OPEN — unchanged; same privilege class as U-1b |
| **U-7** anonymous egress INSERT policy | OPEN decision — unchanged (quarantined in `9002`) |
| **U-8…U-14** | unchanged |
| **A-1** `9001` gate is documentary, not enforced | **OPEN advisory** — out of this phase's scope; would need a guard statement in `9001` SQL, which this phase was told not to touch |
| **A-2** `9002` holds no executable statement | **OPEN advisory** — by design; documented in `deferred/README.md` |
| D-1 / D-2 / D-3 / A-3 | **CLOSED** |

**Static applicability verdict is unchanged: REQUIRES RUNTIME VERIFICATION.** This phase corrected what the
documents *say*; it produced no new evidence about the target platform, and U-1b in particular remains a
privilege question that only a live Supabase project can answer. The Phase 3.3 recommendation —
**READY FOR CONTROLLED SUPABASE TEST**, throwaway project, strict `0001`→`0009`, stop at `9001` until U-1 /
U-1b / U-4 are closed — stands as written.

---

## 10. What was deliberately **not** done

- No SQL file in `supabase/migrations/` or `supabase/deferred/` was edited, including `0001` (A-3 resolved in
  prose instead — §4).
- No FK was removed, retargeted, or made conditional; no policy was re-enabled; the admin UUID was not touched.
- Historical phase reports were not rewritten to remove the now-corrected claims.
- No broad re-audit was performed: item 14's three sub-findings and the numbers needed to state them were the
  only things re-measured.
- `supabase/config.toml` was not created; the Phase 3.3 finding that the package ships none still stands.
