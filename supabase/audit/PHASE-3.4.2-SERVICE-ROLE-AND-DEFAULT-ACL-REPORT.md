# PHASE 3.4.2 — SERVICE-ROLE PRIVILEGES AND PUBLIC-SCHEMA DEFAULT ACL REPORT

**Trigger:** independent Supabase permission audit, issued after `PHASE-3.4.1-VIEW-WRITE-ACCESS-FIX-REPORT.md`.
**Brief:** inspect every client factory and server-side call site, classify each operation as `anon` / user JWT /
`service_role`, diff that against `0009_grants.sql`, grant `service_role` **only** what the app actually does, and fix the
verified default-ACL leak (`MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE` on `anon`/`authenticated`).
**Findings that changed the package:**

1. **`0009` granted `service_role` nothing at all**, while every privileged server path in the app authenticates as that
   role. `BYPASSRLS` is not an object privilege, so on the stated target the admin area, seller area, analytics ingest and
   download resolution would all have returned **42501** after the migration. → `0009` §9.6 / §9.7 / §9.8.
2. **`0009` §9.4 created its own regression**: `REVOKE ALL ON FUNCTION … FROM PUBLIC` also strips `service_role`, which held
   `EXECUTE` only through `PUBLIC`, including for the one RPC the app calls as `service_role`. → §9.8 grants exactly that one
   back.
3. **The public-schema default ACL hands four non-DML privileges to the two public-facing roles**, and §9.1 — being all
   `GRANT` — can never take them away. → `0001` head (future tables) + `0009` §9.9 (existing 20 tables).

**Migrations were NOT applied.** No database connection of any kind was made in this phase. Everything below is either a
read of a file on disk or a statement about the SQL text.

---

## 1. Boundary attestation

| Constraint from the brief | Status | Evidence |
|---|---|---|
| Do not apply migrations | **Honoured** | no `supabase db push`, no CLI query, no DDL/DML issued; the change is text in two `.sql` files |
| Do not modify production | **Honoured** | the live InsForge project was never contacted; §5.4's exclusions are argued from repo text only |
| Do not deploy / merge / push / commit | **Honoured** | `git status` / `git ls-files` run **read-only**; `supabase/` is still untracked (`?? supabase/`), nothing staged |
| Inspect all client factories and server-side call sites | **Done** | §2 — 3 factories in `lib/insforge-server.ts` + the browser client + the Edge-function clients; 93 source files scanned, 202 table call sites + 6 `.rpc(` sites recovered |
| Classify anon / user JWT / service_role | **Done** | §2.2 mapping table, with the binding trace that closes the `adminDb` ambiguity |
| Compare app usage with `0009_grants.sql` | **Done** | §4 diff; the diff is **asymmetric** — `0009` has 141 privileges for roles the app mostly does not use server-side and **0** for the role it does |
| Add only necessary table/view privileges | **Honoured** | 36 privileges over 17 tables, each tied to an observed call site (§3, §4.2); the 3 real tables and both views with no `service_role` call site were **excluded**, not granted |
| Add sequence USAGE/SELECT where required | **Honoured** | `USAGE` only, 2 sequences (§4.3). `SELECT`/`UPDATE` not needed by `nextval()` and not granted |
| Add EXECUTE only for RPCs actually called as service_role | **Honoured** | **1** statement (§4.4). The other five RPC names run on a user JWT |
| Keep `service_role` credentials server-only | **Cannot be enforced in SQL** | see §8.3 — the factories already read `process.env.INSFORGE_API_KEY` (server-only, `import "server-only"`), and 0 key literals exist under `supabase/`; bundle cleanliness is a build-time property |
| Do not grant unnecessary privileges | **Honoured** | no `GRANT OPTION`, no `ALL PRIVILEGES`, no `ALL TABLES IN SCHEMA`, no schema `CREATE`, no `WITH ADMIN` — measured in §5.5 |
| Preserve intended §9.1 SELECT/INSERT/UPDATE/DELETE | **Honoured** | §9.9 names **0** DML keywords; net anon/authenticated DML stays **129** (§5.3), the Phase 3.4.1 figure |
| Verify all changes | **Done statically** | §5 |
| Update the report | **Done** | this file + `migrations/README.md` + `UNRESOLVED-ITEMS.md` U-5/U-16/U-17 + a superseded-banner in the 3.4.1 report |

---

## 2. Factories and call sites

### 2.1 The three server factories (`apps/web/lib/insforge-server.ts`)

| Factory | Lines | Credential | Character |
|---|---|---|---|
| `getAdminClient()` | L11-L27 | `process.env.INSFORGE_API_KEY` passed as `anonKey` | **throws** if the key is absent (L19-L21) — privileged |
| `getUserClient(token)` | L29-L45 | `NEXT_PUBLIC_INSFORGE_ANON_KEY` **plus** `accessToken: token`, `isServerMode: true` | acts as the **end user** |
| `getServerClient()` | L56-L72 | `process.env.INSFORGE_API_KEY` as `anonKey` | documented at L47-L55 as the "strict privileged client", deliberately **no** anon-key fallback |

Both privileged factories feed the same thing: `getAuthenticatedAdmin()` L110 and `getAuthenticatedSeller()` L128 call
`getAdminClient()` and hand the client onward as `adminDb` (L121, L141).

The browser client `apps/web/lib/insforge.ts` (20 lines) holds the **anon key only**; the SDK attaches the stored session
JWT when one exists, so browser traffic is `anon` while logged out and `authenticated` while logged in.

### 2.2 Classification

| Handle | Reaches the target as |
|---|---|
| `insforge` (browser) | `anon` / `authenticated` |
| `getUserClient(token)`, `identityDb`, `userClient` | `authenticated` |
| `getAdminClient()`, `getServerClient()` | `service_role` |
| `adminDb`, `db` (server), `auth.adminDb`, `admin.adminDb` | `service_role` — see the trace below |
| `functions/*.ts` `adminClient`, and `insforge` where it carries `INSFORGE_SERVICE_ROLE_KEY` | `service_role` — dormant (U-12) |

**The `adminDb` ambiguity was closed by tracing bindings, not by assuming them.** Every assignment to a name in
{`adminClient`, `adminDb`, `db`, `insforge`} resolves to `getAdminClient()` / `getServerClient()` / a property carried from
`getAuthenticatedAdmin`/`getAuthenticatedSeller`, or to a function parameter typed `adminDb: any | ReturnType<…>` whose
callers pass one of those. There are **0** non-privileged sources, so all of them are `service_role`. (`lib/insforge.ts`
also exports a browser `insforge`; it is a distinct module and is classified as anon/authenticated.)

### 2.3 Aggregate call-site census

Measured over `apps/web` and `functions/` (the repo has no `scripts/` directory) — 93 files, excluding `node_modules`,
`.next`, `dist`:

| Token | Count |
|---|---|
| `.from("` / `.insert(` / `.upsert(` / `.update(` / `.delete(` rows on audited tables | **202** |
| `.rpc(` | **6** (5 static names + 1 dynamic) |
| files referencing any factory | 46 |
| files referencing a **`service_role`** factory (`getAdminClient`/`getServerClient`/`adminDb`) | **45** |
| files using **only** `getUserClient` | **1** — `app/api/admin/analytics/route.ts` |
| `getAdminClient(` / `getServerClient(` / `getUserClient(` occurrences | 15 / 7 / 15 |

Of those 45, two are not call-site code: `lib/insforge-server.ts` (which defines the factories) and the untracked scratch
script `apps/web/tmp-hosts-read.mjs` — leaving **43** real consumer files: the entire admin + seller + site API surface plus
`app/layout.tsx`, `lib/download/*`, `lib/membership-plans.ts`, `lib/storage-cleanup.ts`. That is exactly the surface that
makes the product work, and it is what §4.2 is about.

---

## 3. The `service_role` operation matrix

Operations the app performs **through a `service_role` handle**, reduced to the privilege PostgREST needs:

| Table | Privileges granted in §9.6 | Representative `service_role` call site |
|---|---|---|
| `analytics_download_clicks` | `INSERT` | `lib/download/click-tracking.ts` L115-L126 (`adminDb.from(… ).insert([...])`) |
| `analytics_page_views` | `INSERT` | `app/api/analytics/track/route.ts` L176-L177 (`upsert(..., { ignoreDuplicates: true })` ⇒ `ON CONFLICT DO NOTHING` ⇒ INSERT only) |
| `analytics_visitors` | `INSERT` | same file L166-L167, same option |
| `categories` | `SELECT` | `app/admin/page.tsx` L1568 |
| `free_download_controls` | `SELECT`, `INSERT`, `UPDATE` | `app/api/admin/free-download-control/route.ts` L14, L71, L78, L84 |
| `manual_payment_submissions` | `SELECT` | `app/api/checkout/manual/route.ts` + admin review path (read-only as service_role) |
| `membership_payments` | `SELECT`, `INSERT`, `UPDATE` | `lib/membership-plans.ts`, `app/api/membership/checkout/route.ts`, `app/api/cron/membership-expiry/route.ts` |
| `order_items` | `SELECT` | admin order views |
| `orders` | `DELETE` (+ `SELECT`/`INSERT`/`UPDATE` already needed elsewhere) | `app/api/checkout/manual/route.ts` L52-L53 |
| `product_download_sources` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `app/api/admin/products/[productId]/download-sources/[sourceId]/route.ts` L133-L134 (DELETE) and the CRUD routes |
| `products` | `SELECT`, `INSERT`, `UPDATE` | `app/api/seller/products/route.ts` L386-L432 (`auth.adminDb` INSERT), `app/admin/page.tsx` L1723-L1837 |
| `profiles` | `SELECT`, `INSERT`, `UPDATE` | `lib/insforge-server.ts` L111-L115 (role check on **every** admin/seller request), `app/api/admin/sellers/route.ts` L100-L155 |
| `site_settings` | `SELECT`, `INSERT`, `UPDATE` | `app/layout.tsx` (site-wide read), 8 `.upsert({ onConflict: … })` sites ⇒ INSERT+UPDATE |
| `software_releases` | `SELECT`, `INSERT`, `UPDATE` | `app/api/seller/products/route.ts` L386-L432 |
| `storage_egress_logs` | `SELECT` | read for quota reporting; the write happens **inside** `log_storage_egress()`, which is `SECURITY DEFINER` |
| `storage_quota_alerts` | `SELECT`, `INSERT`, `UPDATE` | `.upsert({ onConflict })` ⇒ INSERT+UPDATE |
| `vendors` | `SELECT`, `INSERT`, `UPDATE` | `app/api/seller/apply/route.ts` L28-L75 (INSERT), `lib/insforge-server.ts` L131-L135 |

Deliberate **omissions** (each is a claim that the app has no such call site, not an opinion that it is unsafe):

| Object | Not granted | Why |
|---|---|---|
| `licenses`, `license_activations` | anything | reachable only from the dormant Deno handlers (U-12); no `apps/web` `service_role` write path |
| `seller_withdrawals` | anything | both call sites run on `getUserClient(token)` ⇒ `authenticated` (`app/api/seller/withdrawals/route.ts`, `app/api/admin/withdrawals/route.ts`) |
| `public_vendors`, `public_software_releases` | anything | 0 `service_role` call sites; and 3.4.1 just removed their DML for the public roles (U-15) — re-granting writes through a view would reintroduce the owner-bypass shape |
| `SELECT` on the three analytics tables | `SELECT` | written as `service_role`, never read as it; admin reads go through `analytics_report()` on a user JWT |
| `DELETE` on everything except `orders`, `product_download_sources` | `DELETE` | 0 other `service_role` delete sites |
| `TRUNCATE` / `REFERENCES` / `TRIGGER` / `MAINTAIN` | any | PostgREST never issues them; that is the same reasoning used against the public roles in U-16 |

---

## 4. Diff against `0009_grants.sql` (before this phase)

### 4.1 What the file said

| Section | Content | `service_role` |
|---|---|---|
| §9.1 | 141 table/view privileges (anon 68, authenticated 73) | **0 rows** |
| §9.1b | view-DML `REVOKE` × 1 (Phase 3.4.1) | — |
| §9.2 | sequence `USAGE` candidates, commented | **0** |
| §9.3 | 15 function `EXECUTE` (anon 3, authenticated 12) | **0** |
| §9.4 | `REVOKE ALL ON FUNCTION … FROM PUBLIC` × 11 | silently **negative** for the role |
| §9.5 | 2 `setval` | — |

Nothing named the role. That is *faithful*: `14-roles.json` proves `service_role` does not exist on the InsForge source, so
`12-grants-tables.json` has no row for it and a copy-the-export strategy can never produce these grants. It is the one class
of defect the migration package was structurally unable to catch.

### 4.2 Why it is fatal rather than cosmetic

Per the verified facts: `service_role` has `BYPASSRLS` but **is not a superuser**, and the public-schema default ACL does
**not** grant it CRUD on new tables. `BYPASSRLS` removes row filtering; it does not imply `SELECT`/`INSERT`/`UPDATE`/`DELETE`
on an object. A `GRANT` is still required, so with §9.1 as the whole story, every request on a `service_role` handle returns
`42501 permission denied for table …` — including `lib/insforge-server.ts` L111-L115, the admin **identity check** that runs
before any admin route does anything else. The failure mode was the entire `/admin` and `/seller` surface plus download
delivery, not a corner case.

### 4.3 Sequences

`0003` creates 2 sequences (`analytics_download_clicks_id_seq`, `analytics_page_views_id_seq`). The only INSERT path into
those tables is `service_role` (§3), so `USAGE` is required there; `analytics_visitors` has no sequence, which is why §9.7 is
2 statements and not 3. `USAGE` alone suffices for `nextval()` — `SELECT` (read `currval`) and `UPDATE` (write `last_value`)
are not needed. §9.5's `setval()` runs as the migration role, which is the sequence owner, so it needs no grant either.
This answers the `service_role` half of **U-5**; the `anon`/`authenticated` half stays commented because neither role inserts
into those tables anywhere in the app.

### 4.4 The §9.4 self-inflicted wound

`REVOKE ALL ON FUNCTION … FROM PUBLIC` removes the grant that `service_role` — like every other role — was holding through
`PUBLIC`. For eleven of the twelve exposed functions that is harmless: they are trigger internals or admin RPCs the app
calls as `authenticated`. For **`log_storage_egress`** it is a break: its caller is
`apps/web/lib/download/resolve.ts` L308 (`adminDb.database.rpc("log_storage_egress", …)`), i.e. a `service_role` request.
§9.8 re-grants exactly that one function. Full RPC census for completeness:

| RPC | Client | Role |
|---|---|---|
| `log_storage_egress` | `adminDb` (`resolve.ts` L308) | **`service_role`** → §9.8 |
| `analytics_report` | `getUserClient(admin.token)` (`api/admin/analytics/route.ts` L42) | `authenticated` |
| `approve_membership_payment` / `reject_membership_payment` | `getUserClient(admin.token)`, name chosen at L88 | `authenticated` |
| `admin_update_seller_withdrawal` | `getUserClient(admin.token)` (`api/admin/withdrawals/route.ts` L135) | `authenticated` |
| `request_seller_withdrawal` | `getUserClient(token)` (`api/seller/withdrawals/route.ts` L155) | `authenticated` |
| `is_admin` | `apps/web/tmp-hosts-read.mjs` L40 — **untracked local scratch**, referenced by nothing, not in `git ls-files` | excluded; see §8.4 |

### 4.5 Why the trigger chain needed nothing

`0005` defines **16** `SECURITY DEFINER` functions (all with `SET search_path`) and one (`analytics_report`) with no
explicit setting, i.e. invoker rights; `0007` installs 7 triggers. A `DEFINER` function executes its body as its owner
(`postgres`), so trigger side effects — `updated_at`, the profile guard, the quota bookkeeping — do **not** run as
`service_role` and therefore need no `service_role` grants. It is also why `storage_egress_logs` needs only `SELECT`: its
`INSERT` happens inside the `DEFINER` RPC.

---

## 5. Static verification

Nothing here required a database. All figures were re-measured after the final byte was written, by
`.audit-scratch\verify3.ps1` / `evidence.ps1` (throwaway, deleted at the end of the phase; see §9).

### 5.1 `0009_grants.sql` statement census (executable statements only)

| Metric | Value |
|---|---|
| Total executable statements | **211** |
| `GRANT` | **195** |
| `REVOKE` | **13** |
| `SELECT setval` | 2 |
| `SET search_path` | 1 |
| 195 + 13 + 2 + 1 | **211 ✓** |

### 5.2 Per-section counts (statement count derived from section markers)

| Section | Lines | Statements | New this phase |
|---|---|---|---|
| 9.1 table/view privileges (anon/auth) | L16-L168 | 141 | — |
| 9.1b view-DML revoke | L169-L204 | 1 | — |
| 9.2 sequence USAGE (commented) | L205-L222 | **0** | comment-only fix |
| 9.3 function EXECUTE (anon/auth) | L223-L240 | 15 | — |
| 9.4 `REVOKE … FROM PUBLIC` | L241-L274 | 11 | — |
| 9.5 sequence values | L275-L280 | 2 | — |
| **9.6 service_role table privileges** | L281-L341 | **36** | ✅ |
| **9.7 service_role sequence USAGE** | L342-L357 | **2** | ✅ |
| **9.8 service_role function EXECUTE** | L358-L375 | **1** | ✅ |
| **9.9 non-DML privilege hardening** | L376-L403 | **1** (8 lines) | ✅ |

`GRANT … TO service_role` totals **39** = 36 + 2 + 1 ✓.

### 5.3 Privilege arithmetic (parsed from the file's own text)

Every `GRANT`/`REVOKE` was parsed into (object, privilege, role) bits:

| Check | Expected | Measured |
|---|---|---|
| Total GRANT bits | 195 | **195** ✓ |
| — anon table/view DML | 68 | 68 ✓ |
| — authenticated table/view DML | 73 | 73 ✓ |
| — anon/authenticated `EXECUTE` (§9.3) | 15 | 15 ✓ |
| — `service_role` table privileges (§9.6) | 36 | **36** ✓ |
| — `service_role` sequence `USAGE` (§9.7) | 2 | 2 ✓ |
| — `service_role` `EXECUTE` (§9.8) | 1 | 1 ✓ |
| Total REVOKE bits | 183 | **183** = 11 (function `ALL`) + 12 (view DML) + 160 (non-DML) ✓ |
| **Net effective anon/auth DML after §9.1b** | 129 | **129** ✓ (anon 62 + authenticated 67) |
| View privileges left for anon/auth | 4, all `SELECT` | **4** ✓ |
| §9.6 matrix vs the intended matrix (§3) | exact | **17 tables / 36 bits, 0 mismatches** ✓ |
| §9.9 object set | = `0003`'s tables | **20 objects, 20 distinct, set equality TRUE**, 0 views named ✓ |
| §9.9 DML keywords inside the statement | 0 | **0** ✓ — so it provably cannot undo §9.1 |
| §9.9 bits | 4 × 20 × 2 | **160** ✓ (`FROM anon, authenticated`) |
| `0001` executable statements | 6 | 6 ✓, **first** = the `ALTER DEFAULT PRIVILEGES` statement ✓ |

### 5.4 Package integrity

| File | Bytes | Phase 3.4.1 record | Status |
|---|---|---|---|
| `0001_extensions_and_types.sql` | **4 102** | 2 499 | **modified** (ADP block +1 603 B) |
| `0002_helper_functions.sql` | 2 342 | 2 342 | untouched |
| `0003_tables.sql` | 15 775 | 15 775 | untouched |
| `0004_constraints_and_indexes.sql` | 21 404 | 21 404 | untouched |
| `0005_app_functions.sql` | 44 304 | 44 304 | untouched |
| `0006_views.sql` | 1 818 | 1 818 | untouched |
| `0007_app_triggers.sql` | 2 876 | 2 876 | untouched |
| `0008_rls_policies.sql` | 10 909 | 10 909 | untouched |
| `0009_grants.sql` | **27 303** | 16 199 | **modified** (+11 104 B) |
| `../deferred/9001…9004` | 4 096 / 3 514 / 5 280 / 3 411 | same | untouched |

New SHA-256 for the two modified files (the reference points for the next audit):

- `0009_grants.sql` — `56DBA5F60BA87AB3F46DC7F232603C02E4CFCBF02CD2E0AFB198610C13F257EB`, 402 lines, **100 % CRLF, 0 bare LF, no BOM**
- `0001_extensions_and_types.sql` — `F6CB93594C26F57651A3839061D02D0CC89190360DB4658677D7C9606AED6650`, 62 lines, **100 % CRLF, 0 bare LF, no BOM**

Baseline SHAs recorded for the nine untouched files (they were never re-hashed before, so this is the first fixed point):
`0002 41586EB0…90A6C0` · `0003 F9472170…59BC08` · `0004 8C305AC4…2E78E0` · `0005 AB95F1C4…9D7E31` ·
`0006 B15F6171…57F825` · `0007 0E874573…91CDCF` · `0008 817FBBC0…85FD9B` · `9001 A17A9BC5…804A1E` ·
`9002 F2DFAAFA…FE31B1` · `9003 12701643…FFCE72` · `9004 3EC42BF4…C98678`.

Line endings: `0002` (9), `0005` (1 039) and `0008` (32) carry bare `LF` — a **pre-existing** condition in files this phase
did not open (sizes prove it); the two edited files stayed pure CRLF.

### 5.5 Hygiene sweep (0009 + 0001)

| Pattern | Executable occurrences | Note |
|---|---|---|
| `GRANT OPTION` | **0** | 1 textual hit, at `0009` **L293 inside a comment** that says "no GRANT OPTION" |
| `ALL TABLES IN SCHEMA` | **0** | 1 textual hit, `0009` **L387 inside a comment** explaining why it is *not* used |
| `ALL PRIVILEGES`, `TO PUBLIC`, `WITH ADMIN` | **0** | 0 hits at all |
| `service_role` key material (`eyJ…`, `SERVICE_ROLE_KEY=…`) under `supabase/` | **0** | no secret ever entered the package |
| `service_role` in `0001` | **0** | the ADP statement names only `anon` and `authenticated` |
| `CHANGE OF BEHAVIOUR` markers in `0009` | 4 | L170 (§9.1b), L242 (§9.4), L282 (§9.6), L377 (§9.9) — every behavioural break is labelled in place; §9.7/§9.8 carry the `N16 / U-17` register tag in their headers instead |

---

## 6. What was written

### 6.1 `0001_extensions_and_types.sql` — future tables (N15 / U-16)

Inserted as the **first executable statement** in the package:

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM anon, authenticated;
```

Placement is load-bearing: a default-privileges change never rewrites an existing ACL, so it has to precede `0003`.
`FOR ROLE postgres` is the verified migration execution role. The DML defaults are deliberately untouched — the intended DML
set is what §9.1 grants.

### 6.2 `0009_grants.sql` — the four new sections (N15, N16 / U-16, U-17)

- **§9.6** 36 single-privilege `GRANT … TO service_role` lines over 17 tables, in the §9.1 style, one privilege per line, no
  `GRANT OPTION`, preceded by a `CHANGE OF BEHAVIOUR` block that cites the factories and states the omissions.
- **§9.7** `GRANT USAGE ON SEQUENCE public.analytics_{download_clicks,page_views}_id_seq TO service_role;`
- **§9.8** `GRANT EXECUTE ON FUNCTION public.log_storage_egress TO service_role;`
- **§9.9** one 8-line `REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON <20 named tables> FROM anon, authenticated;`

Section order keeps the outcome deterministic: §9.1 grants DML → §9.6–§9.8 add the privileged role → §9.9 removes non-DML
bits last, and since it names no DML privilege, the 129-bit anon/authenticated set is provably unchanged by it.
Comment-only prose was also corrected in the file header (title now names `service_role` and the hardening), §9.1's note
(9.1 "says nothing about service_role; that role … is granted in 9.6-9.8"), §9.2 (see §6.3) and §9.4's note (the PUBLIC
revoke's effect on `service_role`), plus two COUNT NOTEs so a later reader does not read "13 REVOKE" as "13 exposed
functions".

### 6.3 `0009_grants.sql` §9.2 — comment-only correction (closes a deferred Phase 3.4 recommendation)

Phase 3.4 §4.5 reported two documentation defects inside §9.2 — a stale *"sequence privileges were never exported"* claim
(Phase 3.4 had by then read the live `pg_class.relacl` / `pg_default_acl` rows) and a misleading *"**Verified** at execution
time and **granted** minimally"* sentence sitting directly above two **commented-out** statements — and left them "for the
next documentation pass". This phase is that pass: both sentences are rewritten to say what is actually true (source-side
answer exists; target side is still RUNTIME VERIFY; nothing was verified or granted), the role that inserts is named, and the
`anon`/`authenticated` candidates stay commented. **0 executable statements changed** — §9.2 still contains 0 of them, and the
file's statement census stayed at 211 across the edit. §9.7 gained a line recording that its two statements are the ones
Phase 3.4 §4.4 recommended, and §9.8 a line recording why `is_admin` is left un-granted.

---

## 7. Counts and reports superseded by this phase

| Document | Figure as written | Current truth |
|---|---|---|
| `PHASE-3.4.1-VIEW-WRITE-ACCESS-FIX-REPORT.md` §1 L17, §5.1 | "`GRANT` census still **156**", 171 statements, `0009` = 16 199 B / 260 lines, SHA `ADFB93FA…` | GRANT **195**, REVOKE **13**, **211** statements, **27 303 B / 402 lines**, SHA `56DBA5F6…`. Its **129** effective-DML and 4-remaining-view-privilege figures are **unchanged and re-verified** (§5.3) |
| same, §5.4 | `0001` **2 499 B** | **4 102 B** — modified this phase |
| `PHASE-3.3-FINAL-AUDIT.md` L79, §8 | `0009` 12 961 B, `GRANT=156 REVOKE=11` | historical, left as written; superseded twice (3.4.1, then this phase) |
| `PHASE-3-PREPARATION-REPORT.md` L61-L62 | "12 REVOKE" | that 12 was *functions*; file-level `REVOKE` is now **13** (11 §9.4 + 1 §9.1b + 1 §9.9) |
| `migrations/README.md` apply-order row 1 / row 9, inventory, N-table | pre-3.4.2 values | updated: row 1 `1 ADP + 2 ext + 2 types`, row 9 `195 + 13 + 2` with the §9.6–§9.9 breakdown, N1 "all six statements", two new inventory rows, **N15/N16** added, "Regenerating" scoped to N1–N16 with the four `CHANGE OF BEHAVIOUR` line numbers, and a new standing rule that a regeneration from `../audit/` will silently delete §9.6–§9.8, §9.9 and the `0001` ADP statement |
| `migrations/README.md` (this phase) | links only the 3.4.1 report | now links this report in the header block and in the standing rule |
| `UNRESOLVED-ITEMS.md` U-5 | sequence privileges wholly NOT ACCESSIBLE | revised: the `service_role` half is answered by §9.7, the public-role half stays open |
| `UNRESOLVED-ITEMS.md` register + banner | items **U-1…U-15**, one 3.4.1 banner | adds a Phase 3.4.2 banner and **U-16** (non-DML privileges / default ACL, with its four post-apply probes) and **U-17** (the `service_role` set, its exclusions with re-open conditions, and its probes) — both **RUNTIME VERIFY**, neither claimed as proven |
| `audit/README.md` file index | ends at Phase 3.4.1 | new row for this report, carrying the headline counts and the new `0009` SHA |

---

## 8. Runtime verification protocol (ready, **not** executed)

Order matters: run the "before" probes first, because after `0001` the default ACL will have been changed by design.

### 8.1 Before applying anything (read-only)

```sql
SELECT version();                                        -- expect PostgreSQL 17.12
SELECT rolname, rolbypassrls, rolsuper FROM pg_roles
WHERE rolname IN ('anon','authenticated','service_role'); -- expect bypassrls=t, superuser=f for service_role
SELECT r.rolname, d.defaclobjecttype, d.defaclacl
FROM pg_default_acl d JOIN pg_roles r ON r.oid = d.defaclsubject
WHERE d.defaclnamespace = 'public'::regnamespace;        -- the premise of U-16, and of §4.2
```

### 8.2 After `0001`–`0009` (read-only, as the migration role)

The exact probes are in `UNRESOLVED-ITEMS.md` **U-16** (default ACL + `information_schema.table_privileges` +
`has_table_privilege(… 'TRUNCATE'/'REFERENCES'/'TRIGGER'/'MAINTAIN')` over `relkind='r'`) and **U-17**
(`pg_class.relacl` split for `service_role`, `has_sequence_privilege(… 'USAGE')`, `has_function_privilege(… 'EXECUTE')`).
Expected: 36 `service_role` table bits over 17 tables, 2 sequence `USAGE`, 1 function `EXECUTE`, 0 non-DML bits for
`anon`/`authenticated`, 129 anon/auth DML bits.

### 8.3 Behavioural probes (the ones that matter)

With the service key used **from the server only**:

1. `GET /rest/v1/site_settings?select=*` → **200** (proves §9.6 SELECT and that `app/layout.tsx` renders).
2. `POST /rest/v1/analytics_page_views` with a valid body → **201** (proves INSERT **and** sequence `USAGE` in one shot).
3. `PATCH /rest/v1/profiles?id=eq.<non-admin>` → **204/200**, and `PATCH` on the admin profile → refused by
   `enforce_profile_update_guard()` (a guard verdict, not `42501`) — this is the **U-4** interaction to watch.
4. `POST /rest/v1/rpc/log_storage_egress` → **200/204** (proves §9.8 survived §9.4).
5. `GET /rest/v1/license_activations` → **42501** (proves the grant set stayed minimal, not accidentally wide).
6. With the **anon** key: `POST /rest/v1/orders?select=*` → **401/42501**, and `TRUNCATE`-shaped DDL verbs must be
   unreachable — PostgREST exposes no TRUNCATE path, which is the whole premise of U-16.

### 8.4 Residuals deliberately left open

1. **Nothing was executed.** Every §5 figure is text/arithmetic; no ACL was observed.
2. **`0001`'s ADP binds `postgres`-created objects only**, and a platform-managed default-privileges statement running later
   could re-grant the four bits (same hazard class as **U-10**). Probe §8.1 before, §8.2 after.
3. **`MAINTAIN` is PostgreSQL 17+.** On 16 or below both new statements fail with *unrecognized privilege type*. Target is
   17.12; a downgrade must be paired with dropping the keyword.
4. **`is_admin` as `service_role`** stays un-granted because its only such caller is untracked scratch
   (`apps/web/tmp-hosts-read.mjs`). If that file is ever promoted, add one `GRANT EXECUTE ON FUNCTION public.is_admin TO
   service_role;` — note it is moot for RLS, since `BYPASSRLS` means no policy expression (and therefore no `is_admin()`
   call) is evaluated for the role at all.
5. **`licenses` / `license_activations`** gain nothing while the Deno handlers are dormant (**U-12**); porting them silently
   creates `service_role` paths that §9.6 does not cover.
6. **The live InsForge source is untouched.** It has no `service_role` at all, and still carries the U-15 view exposure.
   Remediating the running platform was not authorised and was not done.
7. **Dynamic RPC names.** One call site computes the function name at runtime
   (`app/api/admin/membership-payments/route.ts` L88-L89); both possible values are JWT-routed, so nothing changes today, but
   a future dynamic name on a server client would need EXECUTE that §9.8 does not provide.
8. **One scratch file could not be removed and needs the operator's hand.** `.audit-scratch\out.txt` (54 342 B) is still
   locked by the abandoned census process from early in this phase, so the recycle-bin delete was refused
   (`EBUSY: resource busy or locked`). It is **not** inert: around L262-L267 it holds verbatim values read out of
   `.env.local` / `.env.preview`, and although `.gitignore` covered `.env*` (that rule was line 47 when written; it sits
   at **line 48** after the Phase 3.4.3 `.audit-scratch/` insertion pushed it down), it did **not** cover
   `.audit-scratch/` (`git status` showed `?? .audit-scratch/`). Every other scratch file was deleted. **Before any `git add .`:** close the
   holding `powershell` process (one of those started at 21:20:5x) and delete the file, or add `.audit-scratch/` to
   `.gitignore`. This phase deliberately did not force-delete or overwrite it, and never printed its secret contents.
   **Resolved in Phase 3.4.3 §12 — and the diagnosis above was wrong.** The lock had already been released, so the file
   deleted normally; the directory was then verified empty and removed, and `.audit-scratch/` is now `.gitignore` line 45.
   The `powershell` started at 21:20:5x is **not** the census child — it is an IDE integrated-terminal shell, and every
   live `powershell` was idle with frozen CPU, so **no process was terminated**. A value-level scan of all 62 files under
   `supabase\` against every `.env*` secret found **0** credential values (only the public `NEXT_PUBLIC_INSFORGE_URL`).
   Do **not** follow the “close the holding process” advice above; it is superseded.

---

## 9. Method self-disclosure

- **Throwaway scripts were used and deleted**, apart from one locked file (see §8.4.8). What ran: `scan-clients.ps1`,
  `matrix.ps1`, `verify.ps1`, `verify2.ps1`, `verify3.ps1`, `evidence.ps1` and their outputs, all under `.audit-scratch\`.
  They only read files — no database client, no network call. They are deliberately **not** part of the deliverable, which is
  why §5.3's checks have to be re-implemented if the package is regenerated.
- **An earlier regex-based census script hung** on a catastrophic-backtracking `.*\.rpc\(….*` pattern and was abandoned in
  favour of bounded, per-token scans. The kill attempt failed inside the sandbox (`Get-CimInstance: Access denied`), so an
  orphaned `powershell` process is very likely still running — it is what holds the one scratch file that could not be
  deleted (§8.4.8). Nothing else was affected.
- **Call-site row counts differ slightly across the phase** (207 in the first census, 202 + 6 = 208 here) because the include
  set changed when `scripts/` was named in the include list (it does not exist, so the scan was `apps/web` + `functions/`
  both times) and `.select()`-only rows were dropped. The classification conclusions did not change; no number in §2.3 should
  be read as a repository-wide constant.
- **The receiver heuristic in `evidence.ps1` resolved only a minority of chains** (most rows printed `via ?`), so
  classification came from the **file-level factory inventory** (45 privileged files) plus hand-reading of every table that
  appears on both a privileged and a JWT path. §3's citations are hand-checked, not script-generated.
- **A documentation claim was softened rather than asserted.** §9.9 enumerates the 20 tables instead of using
  `ALL TABLES IN SCHEMA public`. The reason given in the SQL is the scoping choice (the schema also holds the two views, and
  the privilege set a view accepts is not a table's); the underlying per-relkind privilege-validity question could **not** be
  settled from the official pages fetched during the session, so it is recorded as an open detail rather than as fact. The
  enumeration is the safer construction regardless of the answer.
- **No invented object.** Every table/sequence/function named in §9.6–§9.9 exists in `0003`–`0006`; the §9.9 set was proven
  equal to `0003`'s `CREATE TABLE public.*` set programmatically (§5.3).

---

## 10. Recommendation

The package is now internally consistent for all three roles: `anon`/`authenticated` hold exactly the RLS-gated DML the
export showed (minus the view writes removed in 3.4.1, minus the four non-DML bits removed here), and `service_role` holds a
36/2/1 minimum privilege set derived from the code that will use it.

Before `supabase db push`, close in this order: **U-1** and **U-1b** (both `auth.uid()` and the `auth.users` FKs are
platform prerequisites), **U-2** (enum labels), **U-7** (the quarantined policy), then run §8.1 to confirm the two premises
this phase relied on — `service_role` non-superuser/BYPASSRLS and the default ACL contents — because if the target's default
ACL turns out to differ, §9.9 and §9.6 are still correct but no longer minimal.
