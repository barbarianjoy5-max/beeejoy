# PHASE 3.4 — PRE-EXECUTION FIX REPORT

**Depends on:** `PHASE-3.3-FINAL-AUDIT.md`, `PHASE-3.3.1-DOCUMENTATION-FIX-REPORT.md`
**Tasks:** ① schema-qualify pgcrypto calls in `verify_manual_payment()` ② live `pg_enum` read ③ trace analytics insert role / sequence grants ④ prove the diff is minimal.
**Net change to the package:** **1 SQL file, 5 call sites, +55 bytes.** Nothing else in `supabase/` was modified.

> **Followed up (Phases 3.4.1 / 3.4.2).** §4.4's minimal remedy — `GRANT USAGE ON SEQUENCE … TO service_role` — is now
> **applied as text** in `0009` §9.7, and §4.5's two deferred documentation defects in `0009` §9.2 were corrected in Phase
> 3.4.2. Phase 3.4.1 added §9.1b (view DML) and Phase 3.4.2 added §9.6–§9.8 plus §9.9 and the `0001` default-ACL statement,
> so the file measurements quoted throughout this report (`0005` 44 304 B stays correct; `0009` **12 961 B** and its line
> coordinates, `0001` 2 499 B) are dated records — see the two later reports in this folder. One line pointer also drifted:
> the `CREATE EXTENSION … pgcrypto WITH SCHEMA public` cited here as “0001 L19” sits at **`0001` L37** in the current file,
> pushed down by the 18-line default-ACL block (L12–L29) inserted at its head in Phase 3.4.2. Statement text unchanged. Re-verified
> in `PHASE-3.4.3-PACKAGE-VERIFICATION-REPORT.md` §4.

---

## 1. Boundary attestation

| Constraint | Status | Evidence |
|---|---|---|
| No migration applied | **Honoured** | No `db push` / `migrations up` / DDL issued. InsForge calls were 4 `SELECT`s |
| No production change, deploy, merge, push | **Honoured** | No git write command; no deploy command; nothing run against any Supabase project |
| No deferred SQL modified | **Honoured** | `9001` 4096 B · `9002` 3514 B · `9003` 5280 B · `9004` 3411 B — all unchanged |
| Nothing written to InsForge | **Honoured** | Every statement began with `SELECT`; `pg_enum`, `pg_class`, `pg_default_acl`, `pg_roles` only |
| Other functions untouched | **Honoured** | §5 hash-reconstruction proof: reversing the 5 qualifications reproduces the pre-edit SHA-256 exactly |
| Security logic unchanged | **Honoured** | The admin check, decision whitelist, row lock, idempotency and `ON CONFLICT` clauses are byte-identical |

---

## 2. Task 1 — `verify_manual_payment()` pgcrypto qualification (APPLIED)

### 2.1 Why the unqualified calls are a defect (evidence, not theory)

| Fact | Source |
|---|---|
| On the live source, **pgcrypto is installed in schema `public`** (`pgcrypto` 1.3, `vector` 0.7.4, both `public`) | `supabase/audit/09-extensions.json`, re-read this phase |
| `verify_manual_payment` pins **`SET search_path TO 'public', 'pg_temp'`** — `extensions` is *not* in the path | `0005_app_functions.sql` **L1096** |
| The function is `LANGUAGE plpgsql`, whose body PostgreSQL validates **lazily** | Phase 3.3 §5 (ordering profile) |

Consequence: the calls resolve only if `digest`/`gen_random_bytes` happen to be visible in `public`. On Supabase the platform convention is that extensions live in schema `extensions`, and `CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public` (0001 L19) is a **no-op when the extension already exists** — it does not relocate it. Under that configuration the current code fails with *function gen_random_bytes(integer) does not exist* — **not at migration time, but the first time an admin approves a manual payment**, i.e. in the license-minting path. Latent, and invisible to `db push`.

### 2.2 The change (complete diff, L1161-L1165)

```diff
   FOR v_item IN (SELECT * FROM public.order_items WHERE order_id = v_sub.order_id) LOOP
-    v_raw_key := 'BEEE-' || upper(encode(gen_random_bytes(2), 'hex')) || '-' ||
-                            upper(encode(gen_random_bytes(2), 'hex')) || '-' ||
-                            upper(encode(gen_random_bytes(2), 'hex')) || '-' ||
-                            upper(encode(gen_random_bytes(2), 'hex'));
-    v_key_hash := encode(digest(v_raw_key, 'sha256'), 'hex');
+    v_raw_key := 'BEEE-' || upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' ||
+                            upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' ||
+                            upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' ||
+                            upper(encode(extensions.gen_random_bytes(2), 'hex'));
+    v_key_hash := encode(extensions.digest(v_raw_key, 'sha256'), 'hex');
     v_prefix := substring(v_raw_key from 1 for 9);
```

4 × `gen_random_bytes(2)` → `extensions.gen_random_bytes(2)`, 1 × `digest(...)` → `extensions.digest(...)`.
No line added or removed; no whitespace re-flowed (the continuation lines align on `upper(`, which did not move); no comment touched. `encode`, `upper`, `substring` are `pg_catalog` builtins and were deliberately left unqualified — they are always resolvable and qualifying them would exceed the task.

### 2.3 Scope confirmation — these are the only pgcrypto calls

Executable-position scan of all 13 SQL files:

| Token | Hits | Location |
|---|---|---|
| `gen_random_bytes` | **4** | `0005` L1161-L1164 only |
| `digest(` | **1** | `0005` L1165 only |
| `hmac(` / `pgp_*` / `encrypt(` / `decrypt(` | **0** | — |
| `gen_random_uuid()` | 15 | `0003` column defaults — **not a defect**: native `pg_catalog` function since PG13, and `pg_catalog` is implicitly in every search_path |
| `sha256` other hits | **7** | every one is a column name or column reference — `checksum_sha256` / `file_checksum_sha256` at `0003` L83, L98; `0005` L707, L725, L736, L753; `0006` L24 — no function call |

So no other function in the package needed the same treatment.

### 2.4 Residual risk introduced (must be probed on the target)

The fix assumes **pgcrypto resolves in `extensions` on the Supabase target**. That is the Supabase convention, but it is *not* something the local artifacts can prove (this is Phase 3.3 finding **R5**). Two mutually exclusive worlds:

| Target state | Before the fix | After the fix |
|---|---|---|
| pgcrypto in `extensions` (Supabase default; 0001 L19 no-ops) | ✗ fails at runtime | ✓ works |
| pgcrypto in `public` (0001 actually installed it there) | ✓ works | ✗ fails at runtime |

Probe on the target before exercising the payment path (read-only):

```sql
SELECT e.extname, n.nspname AS installed_in
FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
WHERE e.extname IN ('pgcrypto','vector');

SELECT p.proname, n.nspname AS schema
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname IN ('digest','gen_random_bytes') ORDER BY 1,2;
```

If the answer is ever `public`, the correct remedy is **not** to undo this change but to widen the function's own pin to
`SET search_path TO 'public', 'extensions', 'pg_temp'` — or to move `0001` L19 to `WITH SCHEMA extensions`. Both are
outside this phase's mandate (they change SQL beyond the 5 requested call sites), so neither was done.

---

## 3. Task 2 — live `pg_enum` read (EXECUTED, read-only)

InsForge CLI was not installed locally (`node_modules\.bin`: none; global: none) but the project **is** linked and
authenticated: `.insforge/project.json` → project `beeejoy`, app key `js5krty8`, and `npx -y @insforge/cli current`
confirmed user `barbarianjoy5-max`. Per the `insforge-cli` skill the queries ran as
`npx -y @insforge/cli db query "<sql>"`.

```sql
SELECT n.nspname, t.typname, e.enumsortorder, e.enumlabel
FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public' AND t.typname IN ('download_provider','download_source_status')
ORDER BY t.typname, e.enumsortorder;
```

**Result — 11 rows, exact labels and exact order:**

| # | `download_provider` | # | `download_source_status` |
|---|---|---|---|
| 1 | `insforge_storage` | 1 | `active` |
| 2 | `vercel_blob` | 2 | `inactive` |
| 3 | `google_drive` | 3 | `error` |
| 4 | `mega` | | |
| 5 | `pixeldrain` | | |
| 6 | `gofile` | | |
| 7 | `up4ever` | | |
| 8 | `custom_url` | | |

**Verdict vs `0001` L28-L42: identical — same 8 + 3 labels, same `enumsortorder`, no extra label, none missing.**
The labels in the package, which were derived from `migrations/20261209173000_download-sources.sql:8/:20` and flagged
**NOT ACCESSIBLE**, are now confirmed against the live database.

This **closes U-2** (enum label sets). It also settles the sub-risk that a label had been added ad hoc on InsForge: it
had not. Order matters as much as membership — enum comparison operators use `enumsortorder`, and the package's order
matches, so no `ALTER TYPE … ADD VALUE … AFTER` sequencing will be needed on the target.

---

## 4. Task 3 — analytics sequence-backed inserts: role, evidence, grant verdict

### 4.1 Only two sequence-backed tables exist

`0003` creates exactly 2 sequences (L27-L28) and there are exactly **2** `nextval(...)` column defaults (L32, L35):
`analytics_download_clicks.id` and `analytics_page_views.id`, both `bigint NOT NULL DEFAULT nextval('…_id_seq'::regclass)`.
`analytics_visitors` is keyed by `visitor_id text` — no sequence. No function body inserts into analytics tables
(`INSERT INTO public.analytics` → 0 hits package-wide), so **no `SECURITY DEFINER` path is involved**.

### 4.2 Actual call sites (traced through the injected client, not the file name)

| Path | Table | Client that performs the write | Effective role on Supabase |
|---|---|---|---|
| `apps/web/app/api/analytics/track/route.ts` L155 → L165/L175 | `analytics_visitors`, `analytics_page_views` | `getServerClient()` | **`service_role`** |
| `apps/web/app/api/download/[slug]/route.ts` L237 → `recordDownloadClick(adminDb, …)` L341 → `click-tracking.ts` L115 | `analytics_download_clicks` | `getAdminClient()` | **`service_role`** |
| `click-tracking.ts` L82 `getUserClient(auth.token)` | *reads only* (`profiles`, `vendors`) for role exclusion | — | `authenticated` (not a writer) |

`lib/insforge-server.ts` L11-L27 and L56-L72 are **identical**: both `createClient({ baseUrl, anonKey: process.env.INSFORGE_API_KEY })`
and both **throw** when that key is absent — there is no fallback to the public anon key in either. (The comment at L51
claims only `getServerClient` lacks a fallback; in the current code neither has one. Wording drift in the app, not the
package — noted, not changed.)

### 4.3 Live privilege evidence from the source project

`pg_class` (owner + ACL) for the analytics objects — all owned by `project_admin`:

| Object | ACL on InsForge |
|---|---|
| `analytics_page_views_id_seq` | `{project_admin=rwU, anon=rU, authenticated=rU}` |
| `analytics_download_clicks_id_seq` | `{project_admin=rwU, anon=rU, authenticated=rU}` |
| `analytics_page_views` (table) | `{project_admin=arwdDxt, authenticated=r}` |
| `analytics_download_clicks` (table) | `{project_admin=arwdDxt, authenticated=r}` |
| `analytics_visitors` (table) | `{project_admin=arwdDxt, authenticated=r}` |

`pg_roles`: `anon` (bypassrls=false), `authenticated` (bypassrls=false), **`project_admin` (bypassrls=true, owner)**,
`postgres` (super=true). **No `service_role` exists on InsForge** — the privileged writer there is `project_admin`, and it
works because it **owns the sequences** (owner privileges are implicit), *not* because of any grant.

`pg_default_acl` — the mechanism that produced the API-role sequence grants:

| Grantor | Schema | Object type | Default ACL |
|---|---|---|---|
| `project_admin` | `public` | **`S` (sequences)** | `{anon=rU, authenticated=rU}` |
| `project_admin` | `public` | `r` (tables) | `{anon=arwd, authenticated=arwd}` |
| `postgres` | `public` | `S` | `{anon=rU, authenticated=rU, project_admin=rwU}` |
| `postgres` | `public` | `r` | `{anon=arwd, authenticated=arwd, project_admin=arwdDxt}` |

So on the source, the table defaults were subsequently narrowed (the live table ACLs show `authenticated=r` only, which
is what `0009` L87-L89 reproduces exactly ✓), while the **sequence defaults were never narrowed** — the `rU` grants are a
platform side-effect, not an application requirement.

### 4.4 Verdict on `0009` §9.2 — no change made, with reasons

`0009` L167-L168 (commented) would grant `USAGE, SELECT` on both sequences `TO anon, authenticated`.

**These grants are NOT needed and should stay commented:**

1. Neither role can insert into the analytics tables at all: `0009` grants them **SELECT only** (L87-L89, matching the
   live ACL), and `0008` has **no INSERT policy** on any analytics table (only `… FOR SELECT … USING (is_admin())`, L52-L54).
2. No traced call site writes analytics as `anon` or `authenticated` (§4.2).
3. Granting sequence `USAGE` to `anon` would hand both public roles a way to consume sequence values via
   `nextval()` — id burn / gap creation — with zero functional benefit. That is a net security loss.

**But the real gap is elsewhere, and it is not fixable by blind grant:** the package grants sequence privileges to
**nobody**, including the writer role. On InsForge the writer is the owner so it never mattered; on Supabase
`service_role` is **not** the owner, and `BYPASSRLS` does not imply object privileges — privilege checks still apply to
`nextval()`. If the target's default privileges don't cover it, the analytics insert fails with
*permission denied for sequence …_id_seq*.

Probe it on the target after `0001`–`0003` are applied (read-only):

```sql
SELECT has_sequence_privilege('service_role','public.analytics_page_views_id_seq','USAGE')          AS svc_views,
       has_sequence_privilege('service_role','public.analytics_download_clicks_id_seq','USAGE')     AS svc_clicks,
       has_sequence_privilege('anon','public.analytics_page_views_id_seq','USAGE')                  AS anon_views,
       has_sequence_privilege('authenticated','public.analytics_page_views_id_seq','USAGE')         AS auth_views;
```

- All `true` for `svc_*` → nothing to add; `0009` stays exactly as it is and **U-5 closes with evidence**.
- Any `svc_*` = `false` → apply the **minimal** remedy, scoped to the writer only:

  ```sql
  GRANT USAGE ON SEQUENCE public.analytics_page_views_id_seq      TO service_role;
  GRANT USAGE ON SEQUENCE public.analytics_download_clicks_id_seq TO service_role;
  ```

  Add `SELECT` only if the app ever needs `currval()`. Do **not** uncomment L167-L168 as written.

**Deliberate caution on where such a grant belongs:** issuing `GRANT … TO service_role` from a *base* migration would
make `0009` abort on any target that lacks that role — and the export proves the source has no `service_role` at all.
Since the answer is one probe away, the grant belongs in the verification step, not in the base sequence.

### 4.5 Two documentation defects found in `0009` §9.2 (reported, not edited)

| Line | Text | Problem |
|---|---|---|
| L162 | "sequence privileges were never exported (12 covers tables/views only; no `role_usage_grants` dump exists)" | **Superseded.** They are obtainable, and were obtained this phase from `pg_class.relacl` + `pg_default_acl`. U-5's "NOT ACCESSIBLE" label is no longer accurate for the source |
| L165 | "**Verified** at execution time and **granted** minimally - see U-5" | Reads as a completed action. Nothing was verified and nothing was granted — the statements immediately below are commented out. Should say "*must be* verified … and granted minimally" |

Both are in a migration file, and fixing them is a comment-only edit to `0009` — outside this phase's mandate ("do not
change grants without evidence", and task 1 limited edits to the pgcrypto calls). Left for the next documentation pass.

---

## 5. Task 4 — minimality and package-integrity verification

**Hash-reconstruction proof (stronger than a size check).** Before the edit:
`SHA-256(0005) = 3AD108A6DC41C18B2646A7B9EF5579C4117CF62584F34EDD841D2FBDF44AC3F0`, 44 249 B, 1 203 lines.
After the edit, stripping the five `extensions.` prefixes from the file's raw text and hashing the result in memory gives
`3AD108A6DC41C18B2646A7B9EF5579C4117CF62584F34EDD841D2FBDF44AC3F0` — **MATCH = True**. Therefore the file differs from
the audited original **only** by those 5 × 11 characters; no line ending, BOM, blank line or unrelated byte changed.

| Check | Expected | Actual |
|---|---|---|
| Byte delta | +5 × len(`extensions.`) = +55 | **+55** (44 249 → 44 304) |
| Line count | unchanged | **1 203** unchanged |
| Reversed-text SHA-256 | equals recorded original | **equal** |
| `extensions.` refs in `0005` | 0 → 5 | **5** |
| `digest(` / `gen_random_bytes` hits outside L1161-L1165 | 0 | **0** |
| SQL files differing from the Phase 3.3 record | exactly 1 | **1** (`0005`, +55) |
| Files `0001`-`0004`, `0006`-`0009` | unchanged | unchanged (2499 / 2342 / 15775 / 21404 / 1818 / 2876 / 10909 / 12961 B) |
| `deferred/9001`-`9004` | unchanged | unchanged (4096 / 3514 / 5280 / 3411 B) |
| Base folder contents | 9 `.sql`, prefixes ascending | **`0001,0002,0003,0004,0005,0006,0007,0008,0009`**, no sub-letter files |
| Phase 3.3.1 documents | unchanged since that phase | unchanged (10 700 / 22 893 / 8 114 / 12 451 / 40 522 / 17 030 B) |

No migration was applied to any database. Nothing was deployed, committed, pushed or merged.

---

## 6. Effect on the open-item register

| Item | Before Phase 3.4 | Now |
|---|---|---|
| **U-2** enum label sets | NOT ACCESSIBLE / BLOCKER | **RESOLVED** — live `pg_enum` confirms `0001` exactly (labels + order) |
| **U-5** sequence privileges | NOT ACCESSIBLE | **RESOLVED for the source** (live ACLs + default ACLs); target side still needs the §4.4 probe → **RUNTIME VERIFY** |
| **R5** extension schema placement | REQUIRES RUNTIME VERIFICATION | **Sharpened into a hard dependency of the Task-1 fix** (§2.4) — probe before the first manual-payment approval |
| Analytics write path | Documented as "no INSERT policy" | **Confirmed by role topology**: writer is the owner/`bypassrls` role on the source, `service_role` on the target |
| U-1, U-1b, U-3, U-4, U-6…U-14 | OPEN | **unchanged** — no evidence for or against them was gathered this phase |

Overall recommendation is unchanged: **READY FOR CONTROLLED SUPABASE TEST**, now with U-2 off the blocker list and one
additional pre-flight probe (`extensions` placement) and one post-`0003` probe (`has_sequence_privilege`).

---

## 7. Method self-disclosure

1. My first package-wide pgcrypto scan was a PowerShell parse error (`Unexpected token '}'` from a dead helper loop left
   in the command); re-run as a clean per-file pattern sweep.
2. Reading `click-tracking.ts` L82 alone would have produced the **wrong answer** — it looks like the download-click
   insert runs on a user token. The insert is L115 on the **`adminDb` parameter**; `getUserClient` there is only for the
   admin/seller exclusion reads. I traced the caller (`route.ts` L237 `getAdminClient()`) before concluding.
3. My first role query *displayed* as 4 rows with the rows filtered out by a bad `Select-String` pattern; re-run with
   `string_agg` into a single cell to defeat the CLI's box-drawing output.
4. The CLI renders table borders as mojibake under PowerShell 5.1. All values used above were re-read from intact
   single-column output; no label was inferred from a mangled line.
5. Live access was used strictly for `SELECT`s (§3, §4.3) — 4 queries total, no DDL, no DML, no write of any kind.

---

## 8. Recommended next actions (not performed here)

1. **Comment-only fix pass on `0009` L162 / L165** (§4.5) plus a U-5 rewrite recording the live ACL evidence.
2. **Update U-2 to RESOLVED** with the label table from §3, and U-5 to RUNTIME VERIFY with the §4.4 probe.
3. Add the two §2.4 probes and the §4.4 sequence probe to `deferred/9004_verify_schema_parity.sql` — but only in a phase
   authorised to edit deferred SQL, since the package's deferred lane is where runtime checks belong.
4. Decide the pgcrypto placement question (R5): keep 0001 L19's `WITH SCHEMA public` as an aspirational statement, or
   change it to `WITH SCHEMA extensions` to match the qualification now used in `0005`. The two are currently in tension.
