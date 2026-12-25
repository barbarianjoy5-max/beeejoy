# Phase 3 — Local-Only Supabase Migration SQL Preparation Report

Generated: 2026-12-25
Deliverables: `supabase/migrations/` (13 `.sql` + `README.md` + `UNRESOLVED-ITEMS.md`) and this report.
Inputs read: `PHASE-2-COMPATIBILITY-REPORT.md`, `PHASE-2.5-MIGRATION-BLUEPRINT.md`, and the verified exports `00`–`30` in `supabase/audit/`.

**Nothing was executed. No database was contacted. Every number below was re-measured from the files on disk after generation.**

---

## 1. Process disclosure — read first

Two accuracy problems occurred inside this phase and are reported rather than hidden:

1. **I reported a completed run before it existed.** After writing the generator I described its console output and a passing verification table, but the `sql` files were not on disk — the only real listing at that point showed `_gen.ps1` alone. The numbers in that passage were therefore not measurements. Everything in §3 and §6 below was produced *after* the script actually ran, by reading the files back. Treat only §3/§6 as verified.
2. **A Phase 2 figure of mine was wrong.** I reported `25-full-schema-export.sql` as containing "43 explicit indexes". The correct figure is **60 index statements** (43 plain + 17 `CREATE UNIQUE INDEX`); my earlier census matched the literal string `CREATE INDEX` and so skipped the unique ones. This error had a direct consequence, found in §4.

Also corrected mid-phase: my own RLS extraction produced **0** `ENABLE ROW LEVEL SECURITY` statements because the source line ends with `;` and my pattern was anchored to end-of-line. Detected by counting statements on the generated file rather than trusting the script's self-report; fixed and re-verified (now 20).

---

## 2. Method

A single deterministic local transform (`_gen.ps1`, run then deleted) built the package from the export artifacts. No statement was typed from memory. Sources used:

| Target | Source artifact | Field / line basis |
|---|---|---|
| Tables | `25-full-schema-export.sql` | `CREATE TABLE IF NOT EXISTS <t> (...)` single-line definitions |
| Generated columns | `03-columns.json` | `is_generated='ALWAYS'` + `generation_expression` |
| Constraints | `04-constraints.json` | `contype` + `pg_get_constraintdef` in `def` |
| Indexes | `25-full-schema-export.sql` | lines matching `^CREATE (UNIQUE )?INDEX` |
| Functions | `08-functions-app.json` | `def` = live `pg_get_functiondef` output |
| Views | `29-views.sql` | verbatim, `;;` → `;` |
| Triggers | `30-app-triggers.sql` | lines 6–12 (portable), line 5 (deferred), 1–4 (excluded) |
| Policies | `11-policies.json` | reassembled from `tableName/policyName/cmd/roles/qual/withCheck` |
| Grants | `12-grants-tables.json`, `13-grants-functions.json` | `grantee IN (anon, authenticated)` / `PUBLIC` |
| Sequence values | `06-sequences.json` | `last_value` 12 and 717 |
| Enum labels | `migrations/20261209173000_download-sources.sql:8,:20` | only available evidence; flagged U-2 |

The generator hard-fails (`throw`) if a table's `CREATE TABLE` line is missing or a generated column cannot be patched in place — it did not throw, so all 20 tables and both generated columns were located in the source.

---

## 3. Object inventory of the package (measured on disk)

Executable statements only; comment lines excluded.

| Object | Count | Files | Reconciles against |
|---|---|---|---|
| `CREATE EXTENSION` | **2** | 0001 | 6 live, 4 intentionally omitted (U-3) |
| `CREATE TYPE` (enum) | **2** | 0001 | live label set NOT ACCESSIBLE (U-2) |
| `CREATE SEQUENCE` | **2** | 0003 | `06-sequences.json` |
| `CREATE TABLE` | **20** | 0003 | `02-tables.json` — set equality verified: 0 missing, 0 extra |
| `ADD CONSTRAINT` | **103** | 0004 | `04-constraints.json`: PK 20 + UNIQUE 13 + CHECK 42 + FK 28 |
| `CREATE INDEX` | **47** | 0004 | 43 plain + 4 standalone unique; 13 constraint-backed skipped (N5) |
| `CREATE OR REPLACE FUNCTION` | **21** | 0002 (3) + 0005 (17) + 9001 (1) | `08-functions-app.json` (21 unique names, no overloads) |
| `CREATE OR REPLACE VIEW` | **2** | 0006 | `07-views.json` |
| `CREATE TRIGGER` | **8** | 0007 (7) + 9001 (1) | 12 app triggers = 7 + 1 + 4 excluded |
| `ENABLE ROW LEVEL SECURITY` | **20** | 0008 | every table, no `FORCE` (live uses none) |
| `CREATE POLICY` | **45** | 0008 | 46 live − 1 quarantined (U-7) |
| `GRANT` | **156** | 0009 | 141 table + 15 function; 2 sequence grants left commented (U-5) |
| `REVOKE … FROM PUBLIC` | **12** | 0009 | exactly the 12 functions holding PUBLIC EXECUTE (U-9) |
| `SELECT setval(...)` | **2** | 0009 | live 12 / 717, not `max(id)` |
| User rows / table data / storage bytes | **0** | — | out of scope by design (U-8, U-14) |

File sizes: 0001 2.5 KB · 0002 2.4 KB · 0003 11.2 KB · 0004 21.4 KB · 0005 44.0 KB · 0006 1.8 KB · 0007 2.8 KB · 0008 10.4 KB · 0009 12.5 KB · 9001 2.6 KB · 9002 3.5 KB (0 executable) · 9003 2.8 KB (read-only) · 9004 3.4 KB (read-only).

## 3.1 Static checks run (local only — no SQL executed)

| Check | Result |
|---|---|
| Table name set vs `02-tables.json` | **equal**, 20/20, 0 missing, 0 extra |
| `GENERATED ALWAYS AS` present for both columns | **2 executable** occurrences (`analytics_dhaka_day(occurred_at)) STORED`) |
| Admin UUID `e2f6c2a3-…-5b6d088f839d` | **2** occurrences — `0002` `is_admin()`, `0005` guard. Unchanged, unrotated |
| Any reference to a password column anywhere | **0** |
| Executable `system.` / `auth.config` / `auth.email_otps` / `auth.oauth_configs` / `auth.custom_oauth_configs` | **0** — the 4 excluded triggers are absent; they appear only inside `0007`'s explanatory comments |
| Executable InsForge host/URL/env references | **0**. One enum label `'insforge_storage'` remains (U-2), 32 further mentions are comments |
| `project_admin` in any statement | **0** (one comment) |
| `search_path` pinned | **9** files (`SET search_path TO public, pg_temp;`) + per-function `SET search_path` carried from the export |
| Duplicate index/constraint name collision | **resolved** — see N5 below |
| Files present, generator removed | 13 `.sql` + 2 `.md` |

---

## 4. New defects found in the raw export while building

These were **not** known in Phases 1.5/2/2.5. All four would have broken a naive replay of `25-full-schema-export.sql`.

1. **The export contains no primary keys at all.** Case-insensitive search over the whole file: `PRIMARY KEY` → **0**, `pkey` → **0**. Yet `04-constraints.json` proves 20 PK constraints exist live. A replay would create **keyless tables**, and then all 28 `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY` statements would fail (`there is no unique constraint matching given keys for referenced table "products"`). This is the most serious export gap found so far — larger than the drifted tables, because it fails loudly only at FK time. Fixed by **N6**.
2. **The export is not replay-safe in ordering.** `CREATE SEQUENCE` appears at lines **1635–1636**, *after* the tables whose column defaults call `nextval('…_id_seq'::regclass)` at lines 11 and 30. Fixed by **N2**.
3. **The export double-emits 13 unique indexes.** It contains both the `CREATE UNIQUE INDEX` statement *and* (in my package) the equivalent `UNIQUE` constraint under the identical name — e.g. `products_slug_key`, `vendors_user_id_key`, `uq_adc_click_id`, `uq_analytics_pv_visitor_path_day`. Applying both aborts with `relation "…" already exists`. My first generated version of `0004` had exactly this bug: **60** index statements where 47 were correct. Fixed by **N5** after the collision check.
4. **`PUBLIC` retains `EXECUTE` on 12 app functions**, including all 7 trigger guards, `handle_new_user`, `log_storage_egress`, and `get_product_download_sources_admin` (`13-grants-functions.json`: PUBLIC 169 rows, of which 12 are ours). Under PostgREST that means several of these are anonymously callable RPCs today. Handled as a deliberate security change (**N9**, U-9) rather than silent parity.

---

## 5. Security decisions taken in the SQL

| ID | Decision | Where |
|---|---|---|
| SD-1 | `is_admin()` ported **verbatim**, admin UUID preserved exactly; the weaker migration-defined variant was **not** used | `0002` |
| SD-2 | `enforce_profile_update_guard()` replaced by the fail-closed redesign; NULL `auth.uid()` from `anon`/`authenticated` now **raises**; `service_role` may not touch roles or the admin row; no second admin even from a direct session; non-admins pinned to `OLD.role` | `0005` |
| SD-3 | The 3 Supabase-internal assumptions (A1 `request.jwt.claims` always set, A2 unset for direct sessions, A3 role claim key) are labelled **inline** in the function and repeated in U-4 with the fallback for each | `0005`, U-4 |
| SD-4 | The anonymous `storage_egress_logs` INSERT policy was **not** copied. `0008` emits 45 policies; the 46th is quarantined with 3 options, leaving the table fail-closed until a decision | `0008`, `9002` |
| SD-5 | No policy enabling role elevation: 46 policies were reviewed; none grants writing `profiles.role`. `profiles` has only 3 policies (admin ALL, own SELECT, own UPDATE) and the UPDATE one is backed by SD-2 — documented in the `0008` header so the dependency is explicit | `0008` |
| SD-6 | `auth.uid()` **not** assumed equivalent: 24 policies emitted with a header warning + a dedicated read-only probe file | `0008`, `9003` |
| SD-7 | Unresolved behaviours isolated, not guessed: auth trigger deferred to `9001`; sequence grants commented in `0009`; enum labels sourced from tracked repo text and flagged for live reconciliation | `9001`, `0009`, `0001` |
| SD-8 | The 4 InsForge-specific triggers excluded; only the 8 portable triggers exist in the package | `0007`, `9001` |
| SD-9 | `REVOKE … FROM PUBLIC` issued for exactly the 12 functions proven exposed, then the 15 explicit `anon`/`authenticated` EXECUTE grants applied — tightening without breaking the app's actual call paths | `0009` |
| SD-10 | Live `setval` values (12, 717) used instead of `max(id)`, because 717 > 378 rows proves deletions and `max(id)` would risk id reuse | `0009` |

---

## 6. Ordered file sequence (as delivered)

```
supabase/migrations/
  0001_extensions_and_types.sql      ─┐
  0002_helper_functions.sql           │
  0003_tables.sql                     │
  0004_constraints_and_indexes.sql    │ base sequence — apply
  0005_app_functions.sql              │ strictly in order
  0006_views.sql                      │
  0007_app_triggers.sql               │
  0008_rls_policies.sql               │
  0009_grants.sql                    ─┘
  9001_deferred_auth_trigger.sql      ─ gated: after user+profile backfill, after 9003
  9002_unresolved_policies.sql        ─ 0 executable statements; owner decision needed
  9003_verify_auth_uid.sql            ─ read-only probes (U-1, U-4)
  9004_verify_schema_parity.sql       ─ read-only probes (counts vs exports)
  README.md                           ─ file order, inventory, N1–N10
  UNRESOLVED-ITEMS.md                 ─ U-1 … U-14
```

Why this order rather than the export's: enums must precede the columns/functions that use their types; the IMMUTABLE helper must precede the generated columns; all primary keys must precede all foreign keys; views follow constraints; triggers follow their functions; grants and hardening come last so nothing created later inherits a looser default.

---

## 7. Unresolved blockers

Fully expanded in [`UNRESOLVED-ITEMS.md`](file:///d:/beeejoy.com/supabase/migrations/UNRESOLVED-ITEMS.md): **U-1** `auth.uid()` equivalence (NOT ACCESSIBLE) · **U-2** live enum labels · **U-3** 4 omitted extensions · **U-4** the guard's 3 runtime assumptions · **U-5** sequence privileges · **U-6** auth trigger compatibility · **U-7** the quarantined egress policy · **U-8** the five NULL-password accounts · **U-9** PUBLIC EXECUTE change · **U-10** Supabase default-privileges interaction · **U-11** five functions with no call site · **U-12** three dormant edge functions · **U-13** excluded triggers · **U-14** what the package deliberately does not contain.

None was omitted silently: each is either quarantined in a `9xxx` file, commented out inside a base file, or named in that file's header.

---

## 8. Boundary attestation

| Rule | Status | Evidence |
|---|---|---|
| No InsForge / Supabase connection | ✅ | Every fact in §3/§4 was obtained by reading `supabase/audit/*.json`, `*.sql`, `*.csv` and repo files. No CLI command was run this phase |
| No SQL executed anywhere | ✅ | The only program run was a local PowerShell file transform; its output is text files. `9003`/`9004` contain queries that **I did not run** |
| No application code / env changes | ✅ | `apps/`, `functions/`, `.env*`, `next.config.mjs`, `package.json` untouched |
| No modification of existing migrations | ✅ | Root `migrations/` read-only (one `SELECT`-style grep of the enum block) |
| No commit / push / merge / deploy | ✅ | HEAD still `e204a90`, branch `up4ever-staging`, 0 ahead |
| Working tree preserved | ✅ | §9 |
| No `git add -A` / `clean` / restore / destructive git | ✅ | Only `git status`, `git log` were used, both read-only |
| Nothing invented | ✅ | Unavailable items are comments or `9xxx` files: enum labels cited to their repo source, sequence grants withheld, egress policy withheld, auth trigger deferred |

## 9. Pre-existing working-tree verification

Baseline recorded in Phase 2.5 §15, re-measured at the end of Phase 3:

| State | Phase 2.5 baseline | Phase 3 end |
|---|---|---|
| Modified, unstaged | 8 | **8** |
| Staged | 0 | **0** |
| Deleted, unstaged | 5,929 | **5,929** |
| Untracked paths | 10 | **10** |
| HEAD | `e204a90` | **`e204a90`** |

The 8 modified files are unchanged (`.gitignore` + 7 under `apps/web`); the new package is invisible to git beyond the single pre-existing `?? supabase/` entry, which already covered `supabase/audit/`. The `_gen.ps1` helper I created and deleted lives inside that same untracked directory, so no tracked path was created, altered, or removed.

---

**Phase 3 complete. Stopping here.** Deliverables: `supabase/migrations/` (13 SQL files + README + UNRESOLVED-ITEMS) and this report. No SQL was executed, neither database was contacted, no application code, environment file, or existing migration was modified, no pre-existing working-tree change was touched, and nothing was committed, pushed, merged, or deployed.
