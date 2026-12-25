# PHASE 3.4.3 — PACKAGE VERIFICATION REPORT (final)

**Depends on:** `PHASE-3.4-PRE-EXECUTION-REPORT.md`, `PHASE-3.4.1-VIEW-WRITE-ACCESS-FIX-REPORT.md`, `PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md`
**Scope:** re-verify the local package at `D:\beeejoy.com\supabase\` against the seven-point brief. Everything below was
**re-measured from the files on disk in this session** — no figure was inherited from an earlier report.
**SQL changed in this phase: none.** Five documentation files were edited (§8): three corrected defects, one superseded
residual note, one index row — and this report was added.

---

## 1. Boundary attestation

| Constraint | Status | Evidence |
|---|---|---|
| No migration applied | **Honoured** | No `supabase db push`, no `migration up`, no DDL/DML issued anywhere |
| No database contacted (source *or* target) | **Honoured** | Zero `psql` / CLI `db query` / HTTP call to either platform in this phase. All evidence is file reads + one zip read |
| No ZIP created or uploaded | **Honoured** | `supabase\supabase.zip` was **opened read-only** for comparison and never written: 275 353 B, mtime `2026-12-25 22:04:48`, SHA-256 `91CA70E2AF9E482B68F0D7CED7A004B4F37A59429F47485409A9499EFCBF2D45` |
| No commit / merge / push / deploy | **Honoured** | `HEAD` = `e204a90b9bb75e9ef386414aee24f54a643a7583` (2026-12-11), branch `up4ever-staging`; `git reflog -1` top entry is that same commit; `origin/up4ever-staging`, `origin/master`, `master` all still at `e204a90` |
| Nothing tracked was modified | **Honoured** (except one authorised `.gitignore` line) | `git ls-files supabase` → **0 files**; `git status --porcelain` for `supabase` = `?? supabase/` only. The whole package is untracked. The single tracked file edited in this phase is `.gitignore` (**1 insertion, 0 deletions**), done on explicit instruction — see §12 |
| Unrelated working-tree changes preserved | **Honoured** | **8 ` M` + 5 929 ` D`** entries unchanged (§7.3 of the Phase 3.4.2 census set): `.gitignore`, 6 `apps\web` source files, `apps\web\package.json`, and the pre-existing deletions under `apps\web\qa-assets\` / `tmp-hero-verify\`. `??` 11 → **10** only because `.audit-scratch\` no longer exists. `.gitignore` arrived at this phase as a CRLF-autocrlf `M` with an **empty** content diff; it leaves with exactly one added line (§12) and no other modification |
| Deferred lane untouched | **Honoured** | `9001`–`9004` sizes/SHAs unchanged from Phase 3.2/3.3.1 records (§3) |

---

## 2. Item 1 — package layout and integrity verification

`supabase\` contains exactly three directories and one file: `audit\` (**45** files, 44 when `supabase.zip` was built),
`migrations\` (9 `.sql` + 2 `.md` = 11), `deferred\` (4 `.sql` + 1 `.md` = 5), and `supabase.zip`.

### 2.1 The nine base migrations

| # | File | Bytes | CRLF | bare LF | BOM | Executable statements | SHA-256 |
|---|---|---|---|---|---|---|---|
| 1 | `0001_extensions_and_types.sql` | 4 102 | 62 | 0 | no | 5 | `F6CB93594C26F57651A3839061D02D0CC89190360DB4658677D7C9606AED6650` |
| 2 | `0002_helper_functions.sql` | 2 342 | 29 | 9 | no | 2 | `41586EB0A89DE2AB9168C248C4EBBE9BE95054D457101A3BBACA3B7A3990A6C0` |
| 3 | `0003_tables.sql` | 15 775 | 168 | 0 | no | 25 | `F947217078F341487ABE815D9A6DA2EBA2E72F398A1BEA57AC0ABAA7C059BC08` |
| 4 | `0004_constraints_and_indexes.sql` | 21 404 | 190 | 0 | no | 151 | `8C305AC4EB6E565836FBB53BDD21602685EB409CCA6F32D4168F92C0A92E78E0` |
| 5 | `0005_app_functions.sql` | 44 304 | 164 | 1 039 | no | 18 | `AB95F1C4DDBE21744B1D22E1806A5A0BBBAC05783E6A1FCDC845BAB2089D7E31` |
| 6 | `0006_views.sql` | 1 818 | 44 | 0 | no | 3 | `B15F6171D3AD472FC47F8343B8978EF87D7267FDD9667934F2B62B2C357F825C` |
| 7 | `0007_app_triggers.sql` | 2 876 | 35 | 0 | no | 8 | `0E8745737F311DB7D15373665F0E7DC11B77BA1D1AE8DCD703418C1E891CDCF7` |
| 8 | `0008_rls_policies.sql` | 10 909 | 96 | 32 | no | 66 | `817FBBC0ABC06B6D50EADB174DDDFB35C504A13D3690665378B5BC40085FD9B2` |
| 9 | `0009_grants.sql` | 27 303 | 402 | 0 | no | 211 | `56DBA5F60BA87AB3F46DC7F232603C02E4CFCBF02CD2E0AFB198610C13F257EB` |

Base total **489** executable statements. No BOM in any file; every file ends with a newline (`0D 0A`);
**no file ends with an unterminated statement** (verified by a character-level splitter that honours `--` comments,
`/* */` blocks, `''` escapes and `$tag$…$tag$` bodies). Mixed line endings in `0002` (9), `0005` (1 039 — the exported
function bodies) and `0008` (32) are inherited from the export and are harmless to PostgreSQL; deliberately not
normalised, because rewriting would change every SHA-256 in this table.

### 2.2 Statement census per file (splitter output, head tokens)

`0001` `ALTER`=1 `CREATE`=4 · `0002` `CREATE`=1 `SET`=1 · `0003` `CREATE`=24 `SET`=1 · `0004` `ALTER`=103 `CREATE`=47 `SET`=1 ·
`0005` `CREATE`=17 `SET`=1 · `0006` `CREATE`=2 `SET`=1 · `0007` `CREATE`=7 `SET`=1 · `0008` `ALTER`=20 `CREATE`=45 `SET`=1 ·
`0009` `GRANT`=195 `REVOKE`=13 `SELECT`=2 `SET`=1.

Object cross-checks: 20 `CREATE TABLE`, 2 `CREATE SEQUENCE`, functions emitted = **20** (`0002` 1 + `0003` §3.2 2 +
`0005` 17) + 1 deferred (`9001` `handle_new_user()`) = 21 live,
16 `SECURITY DEFINER` of 17 in `0005`, 2 views, 7 triggers, 20 `ENABLE ROW LEVEL SECURITY`, 45 policies, 103
`ADD CONSTRAINT`, 43 `CREATE INDEX` + 4 `CREATE UNIQUE INDEX` = **47**, 4 `GENERATED ALWAYS` columns, 2 enum types
(8 + 3 labels).

### 2.3 `supabase.zip` vs the working tree (read-only comparison, all 60 entries)

**59 of 60 entries are byte-identical to disk.** Every one of the 9 base SQL and 4 deferred SQL files matches, so the
packaged migrations themselves are current. The single difference is `audit/PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md`
(zip 31 639 B / `3F54CD9D…` vs disk 33 667 B / `93EB16ED…`) — the zip predates that report's later refinements. After
this phase the zip is additionally stale for the three documentation files edited in §8.
**No new zip was produced, per instruction.** Consequence to note: anything applied or reviewed from that zip carries
documentation that trails the SQL by one revision; the SQL it contains is the verified set.

---

## 3. Item 6 — deferred `9001`–`9004` confirmed outside the base folder

| Check | Result |
|---|---|
| `.sql` files in `supabase\migrations\` | **9**, prefixes `0001,0002,0003,0004,0005,0006,0007,0008,0009` — contiguous, no gaps |
| Files whose name starts with `9` inside `migrations\` | **0** |
| Sub-letter files (`0003b`, `0003z`, …) | **0** |
| Non-`.sql` in `migrations\` | `README.md`, `UNRESOLVED-ITEMS.md` only |
| `.sql` files in `supabase\deferred\` | **4**: `9001` 4 096 B `A17A9BC5625B687F8CD3672D0CA56F504AE9B0993AF1A270620BFFA9FE804A1E` · `9002` 3 514 B `F2DFAAFA61EF88392C324261684D2FCA9DCBC867850836CCD8760DEED9FE31B1` · `9003` 5 280 B `12701643FD7A2ED2AE6C23AFC4739A85A021567D808FAEF08B10E01FB5FFCE72` · `9004` 3 411 B `3EC42BF4CA0903211CDB8CBE3ED02D926EAB00C7E811354348D7430B10C98678` |
| Deferred statements | `9001` 5 (`SET` + `CREATE FUNCTION` + `REVOKE` + `DROP TRIGGER` + `CREATE TRIGGER`) · `9002` **0** (quarantine notes only) · `9003` 3 read-only `SELECT` probes · `9004` 3 read-only `SELECT` probes |

The Phase 3.2 gate (F-1/N13) holds: nothing in `migrations\` can make `supabase db push` touch `auth.users` DDL, and
`9002` contains no executable statement, so the quarantined anonymous-INSERT policy cannot leak back in.

---

## 4. Item 2 — Phase 3.4 and Phase 3.4.1 changes present

| Phase | Marker | Measured |
|---|---|---|
| 3.4 (pgcrypto qualification) | `extensions.`-qualified calls in `0005` | **5**, at **L1161, L1162, L1163, L1164** (`extensions.gen_random_bytes(2)`) and **L1165** (`extensions.digest(v_raw_key,'sha256')`) — inside `verify_manual_payment()` (header L1092, `SET search_path TO 'public','pg_temp'` L1096). No unqualified `digest`/`gen_random_bytes` call remains in executable position in any of the 13 SQL files |
| 3.4 (enum types) | `CREATE TYPE public.` in `0001` | **2** — statements 4 and 5, 8 + 3 labels |
| 3.4.1 (view write access) | `0009` §9.1b | **present**: L169 header, `CHANGE OF BEHAVIOUR` L170, statement L201-L203 `REVOKE INSERT, UPDATE, DELETE ON public.public_vendors, public.public_software_releases FROM anon, authenticated;`, placed **after** §9.1 |
| 3.4.1 (SELECT preserved) | surviving view DML bits | **4** = the two `GRANT SELECT ON public.public_*` statements × 2 roles |

One stale pointer was found and fixed: `PHASE-3.4-PRE-EXECUTION-REPORT.md` cites the pgcrypto `CREATE EXTENSION` as
“`0001` L19”; it is now **L37**, pushed down by the 18-line default-ACL block (`0001` L12-L29) added in Phase 3.4.2.
Statement text unchanged. Corrected in that report's follow-up banner (§8).

---

## 5. Item 3 — the default-privilege issue (both halves verified present)

**Future tables — `0001` L27-L28, the first executable statement of the package** (confirmed: statement 1 of 5, and
`SET search_path` is absent from `0001` by design, N1):

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM anon, authenticated;
```

Why it must be there: `ALTER DEFAULT PRIVILEGES` affects objects created **after** it and never rewrites an existing
ACL, so it has to precede `0003`. `FOR ROLE postgres` is the verified migration execution role, which is the only role
whose creations this package performs.

**Existing tables — `0009` §9.9, L395-L402:**

```sql
REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON public.analytics_download_clicks, public.analytics_page_views, public.analytics_visitors,
   public.categories, public.free_download_controls, public.license_activations, public.licenses,
   public.manual_payment_submissions, public.membership_payments, public.order_items, public.orders,
   public.product_download_sources, public.products, public.profiles, public.seller_withdrawals,
   public.site_settings, public.software_releases, public.storage_egress_logs,
   public.storage_quota_alerts, public.vendors
FROM anon, authenticated;
```

Verification measured this session:

- objects named = **20**, distinct = **20**; the set is **equal to the `0003` `CREATE TABLE` set** (string-compared sorted lists) — no table missed, none invented;
- the statement contains **no DML keyword** (`SELECT|INSERT|UPDATE|DELETE` → false), so §9.1's intended grants are untouched;
- bits removed = 4 privileges × 20 tables × 2 roles = **160**;
- tables are named explicitly rather than `ALL TABLES IN SCHEMA public` because that schema also holds the two `public_*` views from `0006`, whose acceptable privilege set is not a table's;
- §9.1 issues 141 anon/authenticated DML grants, §9.1b removes 12 → **129 effective** (anon 62 + authenticated 67). Re-derived from the current file, unchanged from Phase 3.4.2;
- `MAINTAIN` requires **PostgreSQL 17** (target verified 17.12). On 16 or below it must be dropped from **both** statements or each fails with *unrecognized privilege type*.

Residual: this binds only objects created by `postgres`. Anything created by another role (`supabase_admin`, a
dashboard SQL-editor session, a later `ALTER DEFAULT PRIVILEGES` by Supabase) keeps its own defaults — probe §U-16 /
§9.2 of the Phase 3.4.2 report; that is **U-10**'s hazard class and stays RUNTIME VERIFY.

---

## 6. Item 4 — minimum `service_role` privilege set (traced, not guessed)

**Method.** Every Supabase client factory in `apps/web/lib/insforge-server.ts` was read: `getAdminClient()` (L11-L27)
and `getServerClient()` (L56-L72) both send the server-only key and therefore authenticate as **`service_role`**;
`getUserClient(token)` (L29-L45) sends the public anon key plus a user JWT → **`authenticated`**. The browser client
(`insforge`) is anon until the SDK attaches a session. A call-site census over `apps\web` (93 relevant files, 202
receiver-attempted `.from()` sites, 6 `.rpc()` sites) then classified each operation; 45 of the 46 factory-referencing
files use a privileged factory, the sole exception being `app/api/admin/analytics/route.ts`.

**Result — the whole grant set is 39 statements, no more:**

| Section | What | Count |
|---|---|---|
| §9.6 (L305-L340) | table privileges over **17** tables, one privilege per statement, **no `GRANT OPTION`** | **36** |
| §9.7 (L355-L356) | `GRANT USAGE ON SEQUENCE public.analytics_download_clicks_id_seq / public.analytics_page_views_id_seq` | **2** |
| §9.8 (L374) | `GRANT EXECUTE ON FUNCTION public.log_storage_egress TO service_role` | **1** |

§9.6 by table (S/I/U/D): `analytics_download_clicks` I · `analytics_page_views` I · `analytics_visitors` I ·
`categories` S · `free_download_controls` S/I/U · `manual_payment_submissions` S · `membership_payments` S/I/U ·
`order_items` S · `orders` D · `product_download_sources` S/I/U/D · `products` S/I/U · `profiles` S/I/U ·
`site_settings` S/I/U · `software_releases` S/I/U · `storage_egress_logs` S · `storage_quota_alerts` S/I/U ·
`vendors` S/I/U. (3 + 3 + 3 + 3 + 3 + 3 + 3 + 1 + 1 + 4 + 3 + 3 + 1 + 3 + 1 + 3 + 1 = **36** ✓)

**Withheld on measured evidence** — this is the “do not grant unnecessary access” half:

| Object | Why nothing was granted | Re-open condition |
|---|---|---|
| `licenses`, `license_activations` | reachable only from the dormant Deno handlers in `functions\` (U-12); no `apps\web` service_role call site | porting those handlers into the Next.js app |
| `seller_withdrawals` | only accessed via `userClient` (end-user JWT) in `api/admin/withdrawals`, `api/seller/withdrawals`; §9.1 already covers `authenticated` | a service_role path added for withdrawals |
| `public_vendors`, `public_software_releases` (views) | no service_role call site reads or writes either | an admin query routed through a view |
| `SELECT` on the 3 `analytics_*` tables | reporting reads them as the end-user JWT through `analytics_report` | a service_role analytics reader |
| `DELETE` everywhere except `orders` and `product_download_sources` | those are the only two tables the app deletes from as service_role | any new delete path |
| `EXECUTE` on the other 5 RPCs (`analytics_report`, `admin_update_seller_withdrawal`, `approve_membership_payment`, `reject_membership_payment`, `request_seller_withdrawal`) | all go through `getUserClient(token)` → covered by §9.3 | moving one to a server-only key |
| `EXECUTE` on `is_admin` | its only service_role caller is an untracked scratch script (`apps/web/tmp-hosts-read.mjs`, no git entry); and `BYPASSRLS` means no RLS policy expression — hence no `is_admin()` call — is evaluated for service_role at all | promoting that script |
| sequences beyond the 2 above | `USAGE` is needed only where `nextval()` runs as service_role; `SELECT`/`UPDATE` (`currval`/`setval`) have no caller, and §9.5's `setval` runs as the owning role | a caller that reads/sets a sequence directly |

`log_storage_egress` EXECUTE (§9.8) is **forced by §9.4**, not requested by the export: §9.4 revokes `PUBLIC` EXECUTE,
which is the only reason the role could reach the function on the source platform. The function is `SECURITY DEFINER`
with a pinned search_path, so it writes `storage_egress_logs` as its owner — which is why §9.6 grants it `SELECT` only.
`BYPASSRLS` was not treated as a privilege: it suppresses policy filtering for a role that already holds the grant.

No `GRANT OPTION`, no `ALL [TABLES] IN SCHEMA`, no wildcard grant, and no credential is present in any SQL file.

---

## 7. Item 5 — pgcrypto: static verdict (no database contact)

The brief forbids contacting either database, so “verify the target project” is answered as far as static evidence and
platform documentation allow, plus an exact probe. **Target-side placement of pgcrypto is not proven by any local
artifact** — it remains finding **R5**.

**Facts measured.**

| Fact | Source |
|---|---|
| On the **source**, pgcrypto lives in schema **`public`**, version **1.3** (and `vector` 0.7.4 `public`) | `audit\09-extensions.json` (6 rows) re-read this phase |
| `0001` L37 asks for `CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;` | current file |
| `0005` L1161-L1165 call `extensions.gen_random_bytes` / `extensions.digest`, inside a function pinned to `SET search_path TO 'public','pg_temp'` (L1096) — so the qualification is load-bearing, not cosmetic | current file |
| Supabase docs: “Most extensions are installed under the `extensions` schema, which is accessible to `public` by default”, and their own examples use `create extension … with schema extensions` | `supabase.com/docs/guides/database/extensions` (read this phase; a documentation fetch, not a DB connection) |
| `gen_random_uuid()` has been **core `pg_catalog` since PostgreSQL 13**; on 17.12 it exists without pgcrypto, and because `pg_catalog` is not in any of these search_paths it is searched **first**, so the 15 unqualified `DEFAULT gen_random_uuid()` column definitions in `0003` resolve to the core function regardless of where pgcrypto sits | `0003` L41, 44, 47, 50, 53, 56, 59, 62, 83, 86, 92, 98, 101, 104, 107 |
| pgcrypto is the **only** remaining extension dependency with an unqualified-vs-qualified conflict; `vector` (L38) has 0 call sites and is parity-only | whole-package scan of `digest|hmac|gen_random_bytes|gen_random_uuid|crypt|gen_salt|pgp_*` |

**The three possible target states and what they mean for this package:**

| Target state | `0001` L37 | `0005` L1161-L1165 | Verdict |
|---|---|---|---|
| pgcrypto already installed in **`extensions`** (Supabase convention) | no-op: `IF NOT EXISTS` matches on extension **name**, so it neither relocates nor errors fatally (a notice at most) | ✓ resolve | package is correct as written |
| pgcrypto installed in **`public`** (i.e. L37 actually created it there) | creates it | ✗ `function extensions.digest(...) does not exist` | **inconsistent** — L37 and `0005` disagree |
| pgcrypto **absent** and unavailable | creates it in `public` | ✗ same failure | inconsistent, same remedy branch |

Failure mode of the two bad branches is **latent**: plpgsql bodies are validated lazily, so `db push` succeeds and the
error surfaces the first time an admin approves a manual payment (the license-minting path). Nothing in `0003` breaks —
its UUID defaults are core functions.

**Probe (read-only, run on the target before exercising that path):**

```sql
SELECT e.extname, n.nspname AS installed_in, e.extversion
FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
WHERE e.extname IN ('pgcrypto','vector');

SELECT n.nspname AS schema, p.proname, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname IN ('digest','gen_random_bytes','gen_random_uuid')
ORDER BY 1,2;

SELECT nspname FROM pg_namespace WHERE nspname = 'extensions';   -- must exist for the qualified calls
```

**Pass criterion:** `extensions.digest(text,text)` and `extensions.gen_random_bytes(integer)` both exist.

**Remedy if they do not** — choose exactly one, never both:
1. `ALTER EXTENSION pgcrypto SET SCHEMA extensions;` (keeps `0005` as written; needs the extension owner); or
2. revert the 5 qualifications in `0005` L1161-L1165 to the export text and move `0001` L37 to
   `WITH SCHEMA public` (already there) — i.e. align everything on `public`; or
3. if pgcrypto is absent entirely, change `0001` L37 to `CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;`.

Also recorded: the trailing comment on `0001` L37 (“needed by `verify_manual_payment`, `gen_random_uuid` defaults”) is
half-obsolete — `gen_random_uuid()` no longer needs pgcrypto on PG 13+. Left in place as a dated rationale; `verify_manual_payment` is still a true consumer.

---

## 8. Documentation corrections made in this phase (exact edits, no SQL touched)

| File | Edit | Why (measured) |
|---|---|---|
| `migrations\README.md` (14 976 → **15 572** B) | N1: “all **six** of its statements” → “all **five**”; new *Counting convention* note under the apply-order table with all 13 per-file totals | `0001` contains exactly 5 executable statements (1 ADP + 2 extensions + 2 types), and the table’s `Statements` column silently omits each file’s `SET search_path` line (rows 2-9 each hide exactly 1). The table is now explicit; row 1 (“1 ADP + 2 ext + 2 types”) was already correct |
| `migrations\UNRESOLVED-ITEMS.md` (44 256 → **45 498** B) | **U-2** rewritten `NOT ACCESSIBLE / BLOCKER` → `RESOLVED` (+ the still-open `'insforge_storage'` decision kept); new Phase 3.4.3 banner | Phase 3.4 §3 closed U-2 against a live `pg_enum` read and its §8.2 asked for this update; it was never applied. Register said “BLOCKER” for something already proven |
| `audit\PHASE-3.4-PRE-EXECUTION-REPORT.md` (20 186 → **20 539** B) | follow-up banner extended: “`0001` L19” → “`0001` **L37**”, 18-line block L12-L29 named | line-reference drift caused by the Phase 3.4.2 head insert |
| `audit\PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md` | §8.4.8 given a “**Cleared in Phase 3.4.3**” sentence | the locked scratch file it describes no longer exists (§10) |
| `audit\README.md` | new index row for this report | folder index must list every phase report |

---

## 9. Final migration file order

**Base sequence — apply strictly in this order, all 9 from `supabase\migrations\`:**

1. `0001_extensions_and_types.sql` — default-ACL hardening **first**, then `pgcrypto`, `vector`, then the 2 enum types
2. `0002_helper_functions.sql` — `analytics_dhaka_day()` (IMMUTABLE; needed by `0003`’s generated columns)
3. `0003_tables.sql` — 2 sequences, 20 tables, then §3.2 `is_admin()` / `is_vendor()`
4. `0004_constraints_and_indexes.sql` — PK ×20 → UNIQUE ×13 → CHECK ×42 → FK ×28 (10 into `auth.users`), 47 indexes
5. `0005_app_functions.sql` — 17 functions incl. the redesigned `enforce_profile_update_guard()`
6. `0006_views.sql` — `public_software_releases`, `public_vendors`
7. `0007_app_triggers.sql` — 7 triggers
8. `0008_rls_policies.sql` — `ENABLE ROW LEVEL SECURITY` ×20, 45 policies
9. `0009_grants.sql` — §9.1 → §9.1b → §9.3 → §9.4 → §9.5 → §9.6 → §9.7 → §9.8 → §9.9

**Never placed in that folder** (`supabase\deferred\`, apply by hand in this order and only past their gates):
`9003_verify_auth_uid.sql` (probe, over HTTP, right after the base sequence) → `9001_deferred_auth_trigger.sql`
(only after users exist and `profiles` is backfilled **and** 9003 passes) → `9002_unresolved_policies.sql` (only after
the owner picks option A/B/C for U-7) → `9004_verify_schema_parity.sql` (parity check last).

---

## 10. Remaining blockers and unresolved runtime tests

**Blockers that must be decided before applying:**

| ID | Issue |
|---|---|
| **U-1** | `auth.uid()` / `auth.role()` availability and the `request.jwt.claims` GUC on the target were never observable from the export. Proven by nothing yet — `9003` must run **over HTTP** (PostgREST), not as the migration role |
| **U-1b** | `0004` creates 10 FKs to `auth.users(id)`: `auth.users` must already exist, `id` must be unique, and `postgres` must hold `REFERENCES` on it, or step 4 aborts |
| **U-4** | Three Supabase-internal assumptions inside the fail-closed `enforce_profile_update_guard()` rewrite |
| **U-6** | GoTrue payload shape for `handle_new_user()` (`raw_user_meta_data`) unverified; trigger deferred |
| **U-7** | The anonymous `storage_egress_logs` INSERT policy is quarantined; owner must choose option A/B/C |
| **U-8** | 5 accounts with `NULL` password on the source — migration of those users is out of package scope but blocks cutover |
| **R5 / §7** | pgcrypto schema placement on the target (probe above; decides §9.8-adjacent runtime behaviour of `verify_manual_payment`) |
| **U-12** | 3 dormant Deno edge functions: porting them re-opens the `licenses` / `license_activations` exclusion in §9.6 |

**Unresolved runtime tests (all RUNTIME VERIFY — nothing in the package has ever executed):**

1. `0001` L27-L28 and `0009` §9.9 actually take effect on PG 17.12 — probe `pg_default_acl` + `information_schema.table_privileges` (U-16 block in `UNRESOLVED-ITEMS.md`), expecting **0** rows for the four privileges and **no** change to the 129 DML bits.
2. A future `CREATE TABLE` by `postgres` inherits the hardened ACL (the reason §9.9 alone was not enough).
3. §9.1b denial: anon `UPDATE`/`DELETE` through `public_vendors` → `42501`, while `GET /public_vendors?select=*` still returns rows (both read sites are `.select()` only).
4. §9.6/§9.7/§9.8 as `service_role`: admin CRUD paths work, the analytics ingest `INSERT` succeeds (sequence `nextval`), the public download redirect calls `log_storage_egress` without `42501`; and the 43 excluded objects/paths **fail** as intended (negative test).
5. §9.4 revokes not breaking anon/authenticated EXECUTE on the 15 functions in §9.3 (the six `.rpc(` call sites).
6. `9003` over HTTP: `auth.uid()` non-null for a real user JWT and null for anon; `9004` object-count parity (20 tables / 215 columns / 80 indexes / 46 policies → 45 emitted + 1 quarantined).
7. R5 probe above, then the manual-payment approval path end-to-end once.

**Scratch cleanup.** Phase 3.4.2 left one file it could not remove: `.audit-scratch\out.txt` (54 342 B), locked by an
orphaned census process (`EBUSY`) and holding verbatim values read out of `.env.local` and `.env.preview`. The lock was
released and the file deleted; the follow-up in **§12** removed the empty directory and added the missing
`.gitignore` rule. No secret value was ever printed by any phase script or copied into any report — proven in §12.4.
Every script and output used in this phase (`final.ps1`, `final.txt`, `stmts.ps1`, `stmts.txt`, `stale.ps1`,
`stale.txt`) was deleted once its numbers were transcribed into §2–§7, so this report is the only surviving artifact of
the re-measurement.

---

## 11. Verdict

The package is **internally consistent and complete as text**: 9 base migrations (489 executable statements, contiguous
`0001`–`0009`, no stray `9xxx`, no BOM, every statement terminated), 4 deferred files correctly isolated outside the
applied folder, Phase 3.4 and 3.4.1 changes present, both halves of the default-privilege fix present and arithmetically
verified (160 non-DML bits + the ADP statement ahead of `0003`, 129 DML bits preserved), and the service_role surface
reduced to **39 statements** with every exclusion justified by a named call-site measurement.

It is **not yet proven against a database** — 8 blockers stand, chief among them U-1/U-1b (the `auth` dependency), and
R5 (pgcrypto placement), which is answerable by one read-only probe. Recommendation is unchanged from Phase 3.4.2:
**do not apply to production; run the base sequence against a throwaway Supabase project only after the §10 pre-flight
probes**, and re-take this report’s SHA table after any change.

---

## 12. Addendum — scratch-lock and secret-residue cleanup (same day, follow-up instruction)

### 12.1 Who held the lock — nobody, and nothing was terminated

| Probe | Result |
|---|---|
| `Test-Path .\.audit-scratch\out.txt` | **False** — the file was already gone, and a deleted file cannot be held open |
| `Get-Process powershell` (7 instances) | every command line is `powershell.exe -NoProfile -noexit -command "try { . …\Qoder IDE\…\shellIntegration.ps1 } catch {}"` — i.e. **persistent IDE integrated-terminal shells**, not the abandoned `powershell -NoProfile -ExecutionPolicy Bypass -File .\.audit-scratch\matrix.ps1` census child |
| CPU sampled twice, 6 s apart (PIDs 15860 / 17076 / 17684) | **identical values** (2.96875 / 1.5625 / 1.828125) → no runaway catastrophic-backtracking loop; all idle |
| Census child from the hung run | **absent** from the process list — it had already exited, which is exactly why the delete succeeded |

**Action taken: none.** No process matched “the one responsible for the locked scratch file”, so terminating any of the
seven would have killed the operator’s own IDE terminals — explicitly out of bounds. This supersedes the Phase 3.4.2
§8.4.8 advice to “close the holding `powershell` process (one of those started at 21:20:5x)”: that guess was wrong, and
PID 17076 (started 21:20:52) is an IDE terminal, not the census script.

### 12.2 Deletion

`.audit-scratch\out.txt` — deleted by the normal file-delete path (no force, no overwrite, no rename, no shell `rm`),
its contents never displayed. The directory was then verified empty (`Get-ChildItem -Force` → **0 entries**) and removed
with a guarded `Remove-Item` whose precondition was “exists **and** zero entries”, so it could not have deleted content.
`Test-Path .\.audit-scratch` → **False**.

### 12.3 Prevention

`.gitignore` line **45** gains `.audit-scratch/`, placed inside the existing `# Scratch and local diagnostics` block.
`git diff --stat` → `1 file changed, 1 insertion(+)`, zero deletions — no existing line was altered or removed.
Verified live: `git check-ignore -v .audit-scratch/` and `… .audit-scratch/probe.txt` both report
`.gitignore:45:.audit-scratch/`, and `git status --porcelain -- .audit-scratch` → **0 lines**.

### 12.4 Secret-leak scan of the package (values never printed)

**Method:** every `KEY=VALUE` pair from the 5 `.env*` files at the repo root and in `apps\web\` was loaded into memory
(values ≥ 14 chars, quotes stripped), then each of the **62** files under `supabase\` (`.md`, `.sql`, `.json` included)
was tested with an exact substring match. Only key *names*, lengths and matched *filenames* were printed.

**Coverage — the sensitive material was actually in the comparison set:**
`INSFORGE_API_KEY` (35), `NEXT_PUBLIC_INSFORGE_ANON_KEY` (69), `UDDOKTAPAY_API_KEY` (40), `UP4EVER_API_KEY` (55),
`ELEVENLABS_API_KEY` (51), `VERCEL_OIDC_TOKEN` (1 186), `UDDOKTAPAY_BASE_URL` (32), `NEXT_PUBLIC_INSFORGE_URL` (42).

**Result: 2 hits, both `NEXT_PUBLIC_INSFORGE_URL`** — in `audit\00-cli-current.txt` and `audit\README.md`. That value is
the project’s public URL: it is a `NEXT_PUBLIC_*` browser-bundle constant and is already written into `AGENTS.md`, so it
is not a credential. **Zero** API keys, anon keys, tokens or passwords appear anywhere in `supabase\` — including in the
`supabase.zip` snapshot, whose 60 entries were compared byte-for-byte in §2.3.

### 12.5 What this does not do

- **No credential was rotated** (per instruction). The exposure was confined to one untracked, never-staged, never-pushed
  local file that no longer exists; whether that warrants rotation is the owner’s judgement, not this addendum’s.
- Recycle-bin or backup copies of the deleted file were not searched — the delete went through the IDE’s normal path.
- The two `.env*` files at the repo root remain ignored (`git status --ignored` shows both), unchanged in this addendum.
- `supabase.zip` was **not** rebuilt, so it still carries the documentation staleness described in §2.3.
