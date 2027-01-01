# `supabase/migrations/` — InsForge → Supabase SQL package

**Status: superseded by reality — this package HAS been applied to production.** The line
below was written on 2026-12-25, before rollout; as of 2027-01-01 the live project
`gjdlhtbfbygbbdekufoy` carries all 16 ledger rows (`20261225203034` … `20270101135956`),
RLS is enabled on 20/20 public tables, and the migration files recovered for the six rows
that were applied without ever being committed live in
[`RECOVERED-MIGRATIONS.md`](RECOVERED-MIGRATIONS.md). Treat the blockers in
[`UNRESOLVED-ITEMS.md`](UNRESOLVED-ITEMS.md) as a **verification checklist against the
running database**, not as pre-apply gates.
Generated 2026-12-25 from the verified live export in `../audit/`. Repaired the same day per
[`../audit/PHASE-3.1-INDEPENDENT-REVIEW.md`](../audit/PHASE-3.1-INDEPENDENT-REVIEW.md) — see
[`../audit/PHASE-3.2-REPAIR-REPORT.md`](../audit/PHASE-3.2-REPAIR-REPORT.md). Hardened the same day per
[`../audit/PHASE-3.4.1-VIEW-WRITE-ACCESS-FIX-REPORT.md`](../audit/PHASE-3.4.1-VIEW-WRITE-ACCESS-FIX-REPORT.md)
and
[`../audit/PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md`](../audit/PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md).
Do **not** apply with `supabase db push` until the blockers in [`UNRESOLVED-ITEMS.md`](UNRESOLVED-ITEMS.md) are closed.

> **This folder holds the base sequence only.** Files `9001`–`9004` were moved to
> [`../deferred/`](../deferred/) in Phase 3.2 (finding F-1): the Supabase CLI applies every `.sql` in
> `supabase/migrations/` and has no ignore mechanism, so a `9xxx` name here was never a real gate.

The package describes **schema, functions, triggers, RLS and privileges only**. It contains no `INSERT` of user data, no password material, and no storage object transfer.

---

## Apply order

### Base sequence — apply strictly in this order

| # | File | Statements | Contents | Why here |
|---|---|---|---|---|
| 1 | `0001_extensions_and_types.sql` | 1 ADP + 2 ext + 2 types | **Head of file:** `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM anon, authenticated` (N15/U-16) — it must precede 3; then `pgcrypto`, `vector`; enums `download_provider` (8 labels), `download_source_status` (3 labels) | Enum labels are column types in 3 and return types in 5; default-ACL changes only affect objects created **after** them |
| 2 | `0002_helper_functions.sql` | 1 | `analytics_dhaka_day()` only | It is IMMUTABLE and the generated columns in 3 need it to already exist, so it cannot move later |
| 3 | `0003_tables.sql` | 2 seq + 20 tables + 2 fn | All live tables incl. the 3 drifted ones, with `click_date`/`view_date` as `GENERATED ALWAYS … STORED`; **SECTION 3.2** then defines `is_admin()` and `is_vendor()` | Sequences precede tables (the export puts them at line 1635, after). The two helpers sit after the last `CREATE TABLE` in the same file because they read `public.profiles` — see N12 |
| 4 | `0004_constraints_and_indexes.sql` | 103 + 47 | PK ×20 → UNIQUE ×13 → CHECK ×42 → FK ×28 (10 of the FKs target `auth.users(id)`, U-1b), then 47 indexes | All PKs exist before any FK, so table order cannot strand a reference |
| 5 | `0005_app_functions.sql` | 17 | Remaining app functions, incl. the **redesigned** `enforce_profile_update_guard()` | Must precede triggers (7) and views referencing tables only |
| 6 | `0006_views.sql` | 2 | `public_software_releases`, `public_vendors` | Depends on tables + constraints |
| 7 | `0007_app_triggers.sql` | 7 | The portable `public` triggers | Their functions are in 3/5 |
| 8 | `0008_rls_policies.sql` | 20 + 45 | `ENABLE ROW LEVEL SECURITY` on 20 tables, 45 policies | Needs `is_admin()` (3 §3.2) and the drifted-table policies |
| 9 | `0009_grants.sql` | 195 + 13 + 2 | Table/view privileges issued 141 for anon/authenticated (**129 effective**), function EXECUTE (anon/authenticated) 15, `REVOKE … FROM PUBLIC` ×11 (functions), view-DML `REVOKE` ×1 (N14/U-15), **service_role** §9.6 36 table + §9.7 2 sequence + §9.8 1 EXECUTE (N16/U-17), non-DML `REVOKE` ×1 = 160 bits (N15/U-16), `setval` ×2 | Last, so hardening is not overwritten by later object creation |

> **Counting convention.** The `Statements` column above counts **object** statements and omits each file's
> `SET search_path TO public, pg_temp` preamble (`0001` has no such preamble). Full executable totals, re-measured
> in Phase 3.4.3 with a comment- and dollar-quote-aware splitter: `0001` 5 · `0002` 2 · `0003` 25 · `0004` 151 ·
> `0005` 18 · `0006` 3 · `0007` 8 · `0008` 66 · `0009` 211 → **489** for the base sequence, plus 11 in
> `../deferred/` (`9001` 5 · `9002` **0** · `9003` 3 · `9004` 3) = 500 for the package. No file ends with an
> unterminated statement.

### Not part of the base sequence — they are **not in this folder**

`9001`–`9004` live in [`../deferred/`](../deferred/). See that folder's [README](../deferred/README.md)
for the full execution procedure, gates and per-file statement counts.

| File | Type | Gate |
|---|---|---|
| `../deferred/9001_deferred_auth_trigger.sql` | `handle_new_user()` rewrite + its `REVOKE` + `on_auth_user_created` (`DROP TRIGGER IF EXISTS` first) | Apply **after** users are created and `profiles` is backfilled, and after `9003` passes **over HTTP** (U-1, U-6) |
| `../deferred/9002_unresolved_policies.sql` | Quarantined policy + verification notes, **0 executable lines** | Owner must pick option A/B/C for U-7 |
| `../deferred/9003_verify_auth_uid.sql` | Read-only probes; sections 2–4 commented as HTTP instructions | Run right after the base sequence (U-1, U-4) — a migration-role run proves nothing |
| `../deferred/9004_verify_schema_parity.sql` | Read-only probes | Run after 9003 to confirm object counts match the export |

`../deferred/9001` is the only file in the package that runs **DDL against** `auth.users` — it is *not* the
only file that references it. Corrected in Phase 3.3.1 (audit findings D-1/D-2); measured on executable
statements only:

- `0004` adds **10 foreign keys `… REFERENCES auth.users(id)`** (L112, L114, L118-L120, L126, L130-L131,
  L135, L137) — 4 `SET NULL`, 4 `RESTRICT`, 1 `CASCADE` (`profiles_id_fkey`), 1 `NO ACTION`.
- `auth.uid()` is called **35 times** across `0003` (2), `0005` (9) and `0008` (24).

So step 4 of the base sequence has an unresolved platform prerequisite: `auth.users` must exist, `id` must
be unique, and the applying role must hold `REFERENCES` on it. This is registered as **U-1b** and is **not**
claimed as proven — see [`UNRESOLVED-ITEMS.md`](UNRESOLVED-ITEMS.md).

The 4 InsForge-specific triggers are excluded everywhere (verified: 0 executable references to `system.` or
`auth.config`/`auth.email_otps`/`auth.oauth_configs`/`auth.custom_oauth_configs`).

---

## Object inventory covered by the package

| Class | Live (verified) | Emitted | Deferred / quarantined / omitted |
|---|---|---|---|
| Extensions | 6 | 2 | 4 (U-3) |
| Enum types | 2 (labels NOT ACCESSIBLE) | 2 from tracked migration | U-2 |
| Tables | 20 | 20 | — |
| Columns | 215 | 215 | 2 converted to `GENERATED ALWAYS … STORED` |
| Sequences | 2 | 2 + 2 `setval` | §9.7 grants `USAGE` on both to service_role (the only INSERT paths); anon/auth usage grants stay commented (U-5) |
| Constraints | 103 | 103 | — |
| Indexes | 80 | 47 explicit + 13 from UNIQUE + 20 from PK | — |
| App functions | 21 | 20 — `0002` (1) + `0003` §3.2 (2) + `0005` (17) | 1 deferred (`handle_new_user`, in `../deferred/9001`) |
| Views | 2 | 2 | write access revoked in `0009` §9.1b (N14, U-15) |
| Triggers (public+auth) | 12 | 7 | 1 deferred, 4 excluded |
| RLS policies | 46 | 45 | 1 quarantined (U-7) |
| Table grants (anon/auth) | 141 | 141 issued, **129 effective** (12 view-DML revoked again in §9.1b) | N14, U-15 |
| Table grants (service_role) | **0** — the role does not exist on the source, so the export has no row for it | 36 across 17 tables (§9.6) | `licenses`, `license_activations`, `seller_withdrawals` and both views excluded by measurement; sequence `USAGE` ×2 (§9.7); `EXECUTE` ×1 (§9.8) — N16, U-17 |
| Non-DML table privileges (anon/auth) | live default ACL grants `MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE` | 160 bits revoked: 4 × 20 tables × 2 roles (§9.9) + the same 4 removed from future tables (0001 head) | N15, U-16 |
| Function grants (anon/auth) | 15 | 15 | — |
| `REVOKE … FROM PUBLIC` | live shows 12 retained | 11 issued here + 1 in `../deferred/9001` | U-9 |
| View DML `REVOKE` (anon/auth) | live grants 12 | 1 statement = 3 privileges × 2 views × 2 roles | N14, U-15 |
| Users / rows / storage objects | 11 / 660 / 82 | **0** | out of scope, by design (U-8, U-14) |

---

## Normalisations applied to the raw export

Each is a deliberate, documented deviation — none invents an object.

| ID | Change | Files | Reason |
|---|---|---|---|
| **N1** | `public.` schema qualification added | 3, 4, 8, 9 | The export mixes qualified and unqualified names. `SET search_path TO public, pg_temp` is pinned in **8 of the 9** files — all except `0001`, which does not need it: all five of its statements are already schema-qualified (`ALTER DEFAULT PRIVILEGES … IN SCHEMA public`, `CREATE EXTENSION … WITH SCHEMA public`, `CREATE TYPE public.…`) and extension scripts run under their own search_path. Audited in Phase 3.3 (A-3) and accepted as-is in Phase 3.3.1 — no SQL changed |
| **N2** | Sequences moved above the tables | 3 | Export emits them at line 1635, *after* the tables that `nextval()` them → replay would fail |
| **N3** | `click_date` / `view_date` rewritten as `GENERATED ALWAYS AS (analytics_dhaka_day(occurred_at)) STORED` | 3 | Export flattens both to plain `date` (0 hits for `GENERATED ALWAYS`); replaying it silently breaks analytics bucketing |
| **N4** | `;;` collapsed to `;` | 6 | Export double-terminates each view |
| **N5** | 13 constraint-backed unique indexes skipped | 4 | The export emits both the constraint and its backing index under the same name → `relation already exists` |
| **N6** | Primary keys and CHECK constraints added from the catalog dump | 4 | The export contains **0** `PRIMARY KEY` and 0 table-level `CHECK` — replaying it alone yields keyless tables and every FK would fail |
| **N7** | `enforce_profile_update_guard()` replaced with the fail-closed design | 5 | Live body treats any `auth.uid() IS NULL` caller as a trusted session (U-4) |
| **N8** | `handle_new_user()` reads `raw_user_meta_data` | ../deferred/9001 | Live body reads `NEW.profile`/`NEW.metadata`, which do not exist in GoTrue |
| **N9** | `REVOKE … FROM PUBLIC` added for 12 functions | 9 (11) + ../deferred/9001 (1) | Live leaves them anonymously callable as RPCs (U-9). The 12th moved with its function in Phase 3.2 (F-2) |
| **N10** | `storage_egress_logs` INSERT policy withheld | 8 → ../deferred/9002 | Anonymous-writable quota table (U-7) |
| **N11** | `USER-DEFINED` → `download_provider` / `download_source_status` on `product_download_sources` | 3 | Phase 3.2 (F-3). The export rendered `information_schema.columns.data_type` verbatim; `USER-DEFINED` is a descriptor, not a type, so the `CREATE TABLE` would abort with *type "user-defined" does not exist*. Types proven from `03-columns.json` (`status` default cast) and the `RETURNS TABLE` signatures in `26-app-functions.sql` (`provider`) — not guessed |
| **N12** | `is_admin()` / `is_vendor()` moved from `0002` to `0003` **SECTION 3.2**, after the tables | 2 → 3 | Phase 3.2 (F-4). Both read `public.profiles`; `is_admin()` is `LANGUAGE sql`, whose body PostgreSQL parses at creation time under `check_function_bodies = on`. Same-file placement makes the order proof-bound instead of filename-dependent — sub-letter names (`0003b`/`0003z`) sort differently under ordinal, culture and Windows enumeration. Bodies byte-identical to `08-functions-app.json -> .def` |
| **N13** | `9001`–`9004` moved out of `supabase/migrations/` into `supabase/deferred/`, plus `DROP TRIGGER IF EXISTS` before the Auth trigger | ../deferred/ | Phase 3.2 (F-1, F-5). The CLI applies every file in `supabase/migrations/`; naming alone was not a gate. Contents preserved (SHA-256 equal across the move) |
| **N14** | `REVOKE INSERT, UPDATE, DELETE` added on `public_vendors` + `public_software_releases` for `anon`/`authenticated` | 9 (§9.1b) | Phase 3.4.1 (U-15). The export grants both roles DML on the two views, and a plain view writes its base tables **as the view owner** — with **0** `FORCE ROW LEVEL SECURITY` in the package, `0008`'s `vendors` policies (L125/L126/L128) would not have bound an anonymous write arriving through `public_vendors`. `SELECT` is kept; the app never writes through a view (0 call sites) |
| **N15** | `MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE` removed from `anon`/`authenticated` — for future tables at the head of `0001` (**before** 3 creates anything) and for the 20 existing tables in 9 §9.9 | 1 + 9 | Phase 3.4.2 (U-16). Verified on the target: the public-schema default ACL gives these four to both roles on every table the migration role creates, and 9.1 can only add. PostgREST issues DML only, so none of the four is used by the app. `MAINTAIN` needs PostgreSQL 17 (target 17.12) |
| **N16** | `service_role` privilege set added: 36 table privileges over 17 tables, `USAGE` on 2 sequences, `EXECUTE` on 1 function | 9 (§9.6–§9.8) | Phase 3.4.2 (U-17). Unimaginable from the export — `service_role` does not exist on InsForge — yet the app's server factories (`getAdminClient()`/`getServerClient()`/`adminDb`) authenticate as it, and `0005`'s redesigned `enforce_profile_update_guard()` already has a `v_jwt_role = 'service_role'` branch. `BYPASSRLS` is not an object privilege, so without this every privileged server path fails 42501. §9.8 is forced by §9.4's own `PUBLIC` revoke |

---

## Recovered sequence — files `0010`–`0014` (added 2027-01-01)

| Ledger version | File | Effect | Recovery source |
|---|---|---|---|
| `20261225203157` | `20261225203157_0010_secure_public_views.sql` | `security_invoker = true` on both public views | live ledger `statements` |
| `20261226035635` | `20261226035635_0011_storage_bucket_policies.sql` | 3 `storage.objects` policies confining authenticated writes to `public-assets/<uid>/…` | live ledger `statements` |
| `20261226043500` | `20261226043500_0012_revoke_anon_privileged_rpcs.sql` | `REVOKE EXECUTE … FROM anon` on 5 privileged RPCs | live ledger `statements` |
| `20261226043512` | `20261226043512_0013_revoke_public_privileged_rpcs.sql` | same 5 revoked `FROM PUBLIC, anon` | live ledger `statements` |
| `20261226194753` | `20261226194753_grant_analytics_dhaka_day_execute.sql` | `EXECUTE` on `analytics_dhaka_day` restored to `authenticated` | live ledger `statements` |
| `20270101130354` | `20270101130354_0014_add_supabase_storage_download_provider.sql` | 9th `download_provider` enum label | live ledger `statements` |

These six rows were already in the production ledger with **no committed file**, so a clean
rebuild silently lost the hardening (view invoker-security, storage bucket policies, the RPC
revokes) — `0009` alone does not reproduce the live ACL. They are named with their ledger
timestamps so `supabase db push` treats them as applied on the current database and replays
them in order on an empty one. Full provenance, the negative search that proved they were
never committed, and the replay-verification limits: [`RECOVERED-MIGRATIONS.md`](RECOVERED-MIGRATIONS.md).

---

## Regenerating

The package was produced by a deterministic local transform of the export artifacts (no database access, no SQL execution). The generator was removed after the run so the folder contains only deliverables; the mapping above (N1–N16 + the per-file source lines in each header) is sufficient to reproduce it from `../audit/`. N14–N16 are not export transforms at all: they are privilege corrections written after the export was read. Inside `0009` each new section header carries its `N`/`U` tag, and the four behavioural breaks carry the words `CHANGE OF BEHAVIOUR` — §9.1b L170, §9.4 L242, §9.6 L282, §9.9 L377.

## Standing rules for this folder

- Do not add a file that replays `migrations/*.sql` — that history is missing 3 tables, 4 functions, 6 policies, and holds **outdated bodies** for `is_admin()` and `enforce_profile_update_guard()`.
- Do not rotate, parameterise, or "clean up" the admin UUID `e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d`. It appears in executable position in `0003` §3.2 and `0005` here, and in 3 application files.
- Do not re-enable the quarantined policy by copying it back into `0008` without recording the chosen option in `UNRESOLVED-ITEMS.md`.
- Do not move a file from `../deferred/` back in here. Any `.sql` placed in this folder **will** be applied by `supabase db push`.
- **A regeneration from `../audit/` will silently delete three things**: the `service_role` grant set (`0009` §9.6–§9.8), the non-DML hardening (§9.9), and the default-ACL statement at the head of `0001`. None of them exists in any export artifact — `service_role` is not a role on the source platform, and the export cannot show a default ACL it did not query. Carry them over by hand and re-run the arithmetic in [`../audit/PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md`](../audit/PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md) §5.2–§5.3 (211 statements = 195 `GRANT` + 13 `REVOKE` + 2 `setval` + 1 `SET`; 129 effective anon/auth DML; 36/17; 2; 1; 160).
