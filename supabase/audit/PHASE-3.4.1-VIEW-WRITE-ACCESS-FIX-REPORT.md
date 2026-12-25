# PHASE 3.4.1 — PUBLIC VIEW WRITE-ACCESS FIX REPORT

**Trigger:** independent review finding after `PHASE-3.4-PRE-EXECUTION-REPORT.md`.
**Finding:** `0009` §9.1 gave `anon` and `authenticated` `INSERT`/`UPDATE`/`DELETE` on the two `public_*` views; a plain
PostgreSQL view writes its base tables **as the view owner**, so `0008`'s `vendors` RLS policies do not bind a write that
arrives through `public_vendors`.
**Correction applied:** the reviewer's `REVOKE`, verbatim, as a new `0009` §9.1b, plus the counts/reports it invalidates.
**Migrations were NOT applied.** Nothing was executed against any database in this phase.

> **SUPERSEDED IN PART by
> [`PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md`](PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md).** The finding,
> the mechanism (§3), the `REVOKE` (§4.1) and the privilege arithmetic result — **129 effective anon/authenticated DML bits,
> 4 view privileges left, all `SELECT`** — are all still current and were re-verified in 3.4.2. What is stale is the file
> measurement: `0009_grants.sql` is now **27 303 B / 402 lines / SHA-256
> `56DBA5F60BA87AB3F46DC7F232603C02E4CFCBF02CD2E0AFB198610C13F257EB`** with **211** executable statements (**`GRANT` 195**,
> **`REVOKE` 13**, `setval` 2, `SET` 1), not 16 199 B / 260 / `ADFB93FA…` / 171 / 156 / 12 — because 3.4.2 added §9.6–§9.8
> (`service_role`) and §9.9 (non-DML hardening) and re-tagged comments. §5.4's `0001` **2 499 B** is also stale: `0001` is now
> **4 102 B** (default-ACL statement, U-16). The line references this report shifted (§6, last row) are approximate again.

---

## 1. Boundary attestation

| Constraint | Status | Evidence |
|---|---|---|
| Do not apply migrations | **Honoured** | No `db push`, no DDL/DML issued anywhere; the change is text in `0009` only |
| Keep `SELECT` grants unchanged | **Honoured** | the 4 `GRANT SELECT ON public.public_*` statements are still present (listed in §5.2); `GRANT` census still **156** |
| Minimal correction, not a re-design | **Honoured** | **1 executable statement added** (117 B); the other 3 121 B added to the file are comments. `0006` view definitions, `0008` policies and every base-table grant untouched |
| Only the appropriate migration file edited | **Honoured** | SQL: `0009_grants.sql` alone. `0006_views.sql` 1 818 B, `0008_rls_policies.sql` 10 909 B — byte-identical to the Phase 3.3 record |
| No deferred SQL modified | **Honoured** | `9001` 4096 · `9002` 3514 · `9003` 5280 · `9004` 3411 B, unchanged |
| No production / deploy / commit / push / merge | **Honoured** | `git status` / `git diff` run **read-only**; `supabase/` is still untracked (`?? supabase/`), nothing staged or written |
| No database connection at all this phase | **Honoured** | Every figure below comes from reading files on disk; zero CLI queries were issued (contrast Phase 3.4 §3/§4.3) |

---

## 2. The finding, confirmed against the artifacts (not accepted on assertion)

| Claim by the reviewer | Verified | Source |
|---|---|---|
| `0006` creates `public.public_vendors` as a simple view over `vendors` | ✅ | `0006_views.sql` L35-L43 — `SELECT id, store_name, slug, bio, cover_url, created_at FROM vendors WHERE (vendors.status = 'active'::text)` |
| `0009` grants `INSERT`, `UPDATE`, `DELETE` to **both** `anon` and `authenticated` on it | ✅ | `0009_grants.sql` L65-L68 (anon) and L137-L140 (authenticated); `public_software_releases` at L61-L64 / L133-L136 |
| Views are security-definer by default → base RLS can be bypassed | ✅ | Confirmed by §3. `0009` also had **no** `FORCE ROW LEVEL SECURITY` to counteract it: 0 occurrences package-wide **and** 0 across the whole `supabase/audit/` export (measured this phase; `UNRESOLVED-ITEMS.md` U-14 already recorded "0 live") |
| A public caller may modify or delete another vendor's active row | ✅ | `0008` L125 *Admins manage all vendors* `FOR ALL USING (is_admin())`, L128 *Vendors update own store* `FOR UPDATE USING (user_id = auth.uid() OR is_admin())`, L126 *Users apply to be vendor* `FOR INSERT WITH CHECK (user_id = auth.uid() AND status='pending' AND commission_rate=15.00)` — all three are evaluated as the **owner** on the view path, i.e. all three are sidestepped |

Two facts the reviewer's wording did not need but that change the severity picture:

1. **The exposure is inherited from the source, not introduced by the migration.** `12-grants-tables.json` holds **15 rows
   per view** (30 for the pair): `project_admin` ×7 — `INSERT`, `SELECT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`,
   `TRIGGER`, i.e. owner-style — plus `anon` ×4 and `authenticated` ×4 (`INSERT`/`SELECT`/`UPDATE`/`DELETE`). The live grant
   script `28-grants-nonowner.sql` **L58-L81** issues exactly those **16 non-owner grants** (8 per view = 3 DML + `SELECT`
   for each of the two roles). So the running InsForge project is exposed today; `0009` reproduced that faithfully, which is
   what §9.1's "reproduces the live grant set exactly" promised. That promise had to be narrowed, and it now is.
2. **`public_software_releases` cannot be written today.** `0006` L19-L32 joins `software_releases sr JOIN products p`,
   and a view containing a JOIN is **not** auto-updatable, so PostgreSQL rejects DML on it. Its 6 DML grants are inert —
   but inert *by accident of the current definition*, which is precisely why the reviewer's bundle of both views is the
   right call: a future rewrite of the view would silently arm privileges that were granted for no reason.

---

## 3. Mechanism (why this is a bypass, not just a wide grant)

For a plain (non-barrier, non-key-preserved) view, PostgreSQL checks the caller's privilege **on the view** and then
accesses the base table with the **view owner's** privileges. Three consequences:

- `0008`'s policies are row filters that RLS applies *to the role executing the base-table access*. On the view path that
  role is the owner — a platform admin role (`project_admin` on the source; on Supabase the role that runs migrations,
  also owner-like). A table owner is **exempt from its own table's RLS** unless `FORCE ROW LEVEL SECURITY` is set.
- Therefore `anon` + `public_vendors` + no `FORCE RLS` = **unrestricted** `UPDATE`/`DELETE` over every
  `status = 'active'` vendor row, and `INSERT` that ignores the `pending` / `commission_rate = 15.00` approval gate.
- `WITH CHECK OPTION` would not have helped either (it re-checks the view's own `WHERE`, not the base policies), and no
  `security_barrier` was in place. The only in-scope fix was the privilege layer: **remove the write grants.**

`public_vendors` is auto-updatable (single base table, no aggregation/DISTINCT/JOIN/window), so the REST layer
(PostgREST on Supabase) maps `POST`/`PATCH`/`DELETE` on `/rest/v1/public_vendors` straight to DML. The read paths the app
actually uses are unaffected by the revoke (§4.2).

---

## 4. The change

### 4.1 `0009_grants.sql` §9.1b — the correction (verbatim from the review)

```sql
REVOKE INSERT, UPDATE, DELETE
ON public.public_vendors, public.public_software_releases
FROM anon, authenticated;
```

Placed at **L195-L197**, after the last §9.1 `GRANT` (L161) and before §9.2 (L199). Ordering is what makes the resulting
ACL deterministic: the 12 privileges are granted in §9.1 and taken back in §9.1b within one file, in one session, so the
end state cannot depend on how a client splits statements. The section number is `9.1b`, not a new `9.6`, deliberately:
`9.2`–`9.5` are referenced by name in three existing reports and in `UNRESOLVED-ITEMS.md`, and renumbering would have
invalidated those citations for no gain.

### 4.2 Prose edits in the same file (comment-only, no semantic drift)

| Where | Why |
|---|---|
| File title line (L13) | "…and function-privilege hardening" → "…function-privilege hardening, view-write hardening" |
| §9.1 header (L17-L20) | Its claim "*reproduces the live grant set exactly … Tightening that set … is NOT made here*" became false the moment §9.1b existed. Now: "17 objects (15 tables + the 2 public views)" and "…is NOT made here - except for the two public views, whose DML is revoked again in 9.1b below (N14 / U-15)" |
| §9.1b rationale block (L163-L194) | Records the evidence chain, the auto-updatability distinction, the app read sites, the arithmetic, and the fact that §9.1 stays faithful to the export |
| §9.4 COUNT NOTE 2 (L240-L243) | A whole-file `^REVOKE` census now returns **12** — the same number as the "12 exposed functions" story in U-9/F-2. Without this note, a future auditor would conclude the missing `handle_new_user` revoke was restored. Now spelled out: 11 function revokes here + 1 view-DML revoke in §9.1b, and the deferred 12th function revoke still lives in `../deferred/9001` |

### 4.3 Documents updated

| File | Edit |
|---|---|
| `supabase/migrations/README.md` | apply-order row 9: `156 + 11 + 2` → **`156 + 12 + 2`** with the new contents breakdown; inventory row *Views* → "write access revoked in `0009` §9.1b"; row *Table grants (anon/auth)* → "141 issued, **129 effective**"; new row *View DML `REVOKE`*; **new normalisation `N14`**; "N1–N13" → "N1–N14" (10 700 → 11 492 B) |
| `supabase/migrations/UNRESOLVED-ITEMS.md` | Phase 3.4.1 banner; **new item U-15** (mechanism table, the exact statement, what is *not* claimed, and the post-apply probe) (22 893 → 28 473 B) |
| `supabase/deferred/README.md` | *not* edited — its sentence "`0009` §9.4 now issues 11 revokes instead of 12" remains literally true (§9.4 still issues exactly 11); the file-level ambiguity is handled by COUNT NOTE 2 inside `0009` |
| `supabase/audit/README.md` | index row for this report |

Prior phase reports (`PHASE-3`, `3.1`, `3.2`, `3.3`, `3.4`) were **left as written** — they are point-in-time evidence, and
this package's method self-disclosure convention is to record a correction forward, not to rewrite history. Their
superseded figures are listed in §6.

---

## 5. Static verification

No migration was applied, so the checks below are the strongest available short of a live run.

### 5.1 Statement and ordering census (`0009_grants.sql`, executable lines only)

| Metric | Before | After | Note |
|---|---|---|---|
| `^GRANT ` | 156 | **156** | unchanged — nothing new was granted |
| `^REVOKE ` | 11 | **12** | 11 function revokes (§9.4) + 1 view-DML revoke (§9.1b) |
| `SELECT setval` | 2 | 2 | — |
| `SET search_path` | 1 | 1 | still L11 |
| `WITH CHECK OPTION` / `security_barrier` / `FORCE ROW LEVEL` in `0006` | 0 | **0** | unchanged — the fix is privilege-level, as scoped |
| Last §9.1 `GRANT` line | — | L161 | `REVOKE` at **L195** ⇒ strictly after, ordering proven |
| File size / lines | 12 961 B / 219 | **16 199 B / 260** | +3 238 B = **117 B statement** + 3 121 B prose |
| Executable lines / terminating `;` | 170 / 170 (one statement per line) | **173 / 171** | 171 statements = 156 `GRANT` + 12 `REVOKE` + 2 `setval` + 1 `SET search_path`; the only two unterminated executable lines are the first two lines of the new 3-line statement ✓ |
| Line endings / BOM | 100 % CRLF, none | **100 % CRLF (260), no BOM** | no re-flow, no encoding change |
| SHA-256 | `30A8F283…8AB71093` | `ADFB93FA52F80666AFF46ED0CA5536D8BC0260F8539DDACF111AF498C92BBE2D` | recorded for the next audit |

### 5.2 Privilege arithmetic (simulated, from the file's own text)

Every `GRANT … ON public.<obj> TO <role>` in the file was parsed into a (object, privilege, role) set, then the §9.1b
revoke was applied against it:

| Check | Result |
|---|---|
| `GRANT` statements parsed | **141** in §9.1 (anon **68**, authenticated **73**) + 15 in §9.3 (anon 3, authenticated 12) = **156** ✓ matches Phase 3.3 §8 |
| §9.1b statement matched exactly as written | **yes** (single 3-line statement, `INSERT, UPDATE, DELETE` × `public_vendors`, `public_software_releases` × `anon`, `authenticated`) |
| Revoke targets that were actually granted | **12 / 12** — the revoke is exactly co-extensive with the exposure; it strips nothing that was not granted, and leaves no granted DML privilege unrevoked |
| Net effective §9.1 privileges | **141 − 12 = 129** |
| View privileges remaining | **4**, all `SELECT`: `GRANT SELECT ON public.public_software_releases TO anon` / `… TO authenticated`, `GRANT SELECT ON public.public_vendors TO anon` / `… TO authenticated` |
| Grantor-side caveat | `PUBLIC` holds no DML on views by default, so no `REVOKE … FROM PUBLIC` is needed for the same effect; the §9.4 revokes are function-only |
| Base-table grants for `vendors` / `software_releases` | **untouched** (`vendors` L85-L88 anon / L158-L161 authenticated; `software_releases` L73-L76 anon / L146-L149 authenticated) — writes there stay RLS-bound, which is the app's actual mechanism |

### 5.3 Blast radius on application code (measured, not assumed)

`apps/` references to the two views: **4 hits, 0 writes.**

| Site | Operation |
|---|---|
| `apps/web/app/page.tsx` L179-L181 | `.from("public_vendors").select("id, store_name, slug, bio, cover_url, created_at")` |
| `apps/web/app/products/[slug]/page.tsx` L65-L68 | `.from("public_vendors").select(…)` + `.eq("id", …)` |
| `apps/web/app/api/sellers/[username]/route.ts` L16 | comment only — the code reads the base `vendors` table |
| — | `public_software_releases`: **no app call site at all** |

No `.insert(`, `.update(`, `.upsert(` or `.delete(` targets either view, so the revocation cannot break a read path or a
write path. The storefront keeps working; nothing loses a capability it used.

### 5.4 Package integrity (nothing else moved)

`0001` 2499 · `0002` 2342 · `0003` 15775 · `0004` 21404 · `0005` **44304** (Phase 3.4 value, unchanged this phase) ·
`0006` 1818 · `0007` 2876 · `0008` 10909 · `deferred/9001` 4096 · `9002` 3514 · `9003` 5280 · `9004` 3411 — all identical
to the Phase 3.3/3.4 records. `0009` 12961 → **16199**. Base folder still holds 9 `.sql` files, prefixes `0001`–`0009`,
no sub-letter files.

---

## 6. Counts/reports superseded by this phase

| Document | Figure as written | Current truth |
|---|---|---|
| `PHASE-3-PREPARATION-REPORT.md` L61-62 | `GRANT` 156 · `REVOKE … FROM PUBLIC` 12 · 0009 "12.5 KB" | GRANT **156** still ✓; file-level `REVOKE` = **12** now (11 §9.4 + 1 §9.1b) — a *different* 12 than the 12 exposed functions; 0009 = **16 199 B** |
| `PHASE-3.1-INDEPENDENT-REVIEW.md` L191, L220 | "141 table + 15 function GRANT → 2 commented seq GRANT → 12 REVOKE → 2 setval"; "156 GRANTs — 71 to anon, 85 to authenticated" | the §9.1/§9.3 grant split is unchanged ✓; the statement chain gains **§9.1b REVOKE** between the grants and §9.2. Its recommendation at L229 ("revoke anon write privileges table-by-table where no policy permits them") is a **separate, still-open** item — §9.1b only covers views |
| `PHASE-3.2-REPAIR-REPORT.md` L256-257, L100 | `REVOKE … FROM PUBLIC` "11 + 1 deferred = 12" | still true **for functions**; `0009` now contains 12 `REVOKE` statements overall — see COUNT NOTE 2 |
| `PHASE-3.3-FINAL-AUDIT.md` L79, L285-287 | `0009_grants.sql` **12 961 B**; `GRANT=156 REVOKE=11 SELECT setval=2` | size **16 199 B**; `REVOKE=12`. Its `FORCE ROW LEVEL SECURITY = 0` measurement is the premise this fix relies on |
| `PHASE-3.4-PRE-EXECUTION-REPORT.md` §4.4/§4.5 line refs | `0009` L161-L168 (§9.2), L167-L168 (commented seq grants), L87-L89 (analytics `SELECT`), L162, L165 | Two different shifts. Inside §9.1, lines after the header note moved **+2** (the note grew by 2 comment lines): analytics `SELECT` **L87-L89 → L89-L91**, `vendors` anon L83-L86 → L85-L88, the view grants L59-L66/L131-L138 → **L61-L68 / L133-L140**. Everything after the §9.1 block moved **+38**: §9.2 L161 → **L199** (its commented candidate grants L167-L168 → **L205-L206**, and the two defective comment lines L162/L165 → **L200/L203**), §9.3 → L208, §9.4 → L226, §9.5 → L256. No substance of §4.4/§4.5 changed — only coordinates |

---

## 7. Runtime verification protocol (ready, **not** executed)

The reviewer asked to "verify that public SELECT still works while UPDATE/DELETE through `public_vendors` are denied".
That cannot be proven from an unapplied package, so it is specified here for the controlled Supabase test. Run after
`0001`–`0009` in a throwaway project, as the migration role for the SQL and **over HTTP with the anon key** for the
behavioural half (per U-1 / F-6, `SET ROLE` mints no JWT and proves nothing).

```sql
-- 7.1 catalogue view of the result (expect exactly 4 rows, all SELECT)
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN ('public_vendors','public_software_releases')
  AND grantee IN ('anon','authenticated')
ORDER BY table_name, grantee, privilege_type;

-- 7.2 boolean probe, immune to information_schema filtering quirks
SELECT c.relname,
       has_table_privilege('anon', c.oid, 'SELECT') AS an_sel,
       has_table_privilege('anon', c.oid, 'INSERT') AS an_ins,
       has_table_privilege('anon', c.oid, 'UPDATE') AS an_upd,
       has_table_privilege('anon', c.oid, 'DELETE') AS an_del,
       has_table_privilege('authenticated', c.oid, 'SELECT') AS au_sel,
       has_table_privilege('authenticated', c.oid, 'UPDATE') AS au_upd,
       has_table_privilege('authenticated', c.oid, 'DELETE') AS au_del
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('public_vendors','public_software_releases');
-- PASS: every *_sel true; every ins/upd/del false
```

```bash
# 7.3 behaviour, with the publishable anon key only (no JWT)
#     (a) read must still succeed
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
  "$URL/rest/v1/public_vendors?select=id,store_name,slug&limit=1"          # expect 200

#     (b) write must be refused  ->  42501  (permission denied for view)
curl -s -w '\n%{http_code}\n' -X PATCH \
  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"store_name":"taken over"}' \
  "$URL/rest/v1/public_vendors?id=eq.<some-active-vendor-id>"              # expect 403 / 42501

#     (c) delete and (d) insert must be refused the same way
curl -s -w '\n%{http_code}\n' -X DELETE  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
  "$URL/rest/v1/public_vendors?id=eq.<some-active-vendor-id>"               # expect 403 / 42501
curl -s -w '\n%{http_code}\n' -X POST -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
  -H 'Content-Type: application/json' -H 'Prefer: return=minimal' \
  -d '{"store_name":"ghost","slug":"ghost","status":"active"}' \
  "$URL/rest/v1/public_vendors"                                            # expect 403 / 42501
```

```sql
-- 7.4 and the row must be untouched:
SELECT id, store_name, slug, status FROM public.vendors WHERE status = 'active' ORDER BY created_at;
```

Also worth asserting while the target is up, because it is the reason this class of bug recurs:
`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('vendors','software_releases');`
→ `relrowsecurity = true`, **`relforcerowsecurity = false`**. If the owner of `public_vendors` on the target turns out to
be a role that is *not* `bypassrls`/owner of `vendors`, then the base policies would have applied even before this fix —
worth knowing, but it does not change the decision: an unprivileged owner would also have broken the `SELECT` path.

**Until §7 is run, U-15 stays `RUNTIME VERIFY`.** The static record proves the statement is correct, targeted and
harmless to the app; it does not prove the server's behaviour.

---

## 8. Residual issues deliberately left open

| # | Item | Why left |
|---|---|---|
| 1 | The **live InsForge** project still carries the same grants (`28-grants-nonowner.sql` L58-L81) | Remediating the running source was not authorised; nothing was executed against it. Needs an explicit decision: revoke on source too, or accept until cutover |
| 2 | `WITH CHECK OPTION` / `security_barrier` not added to `0006` | Beyond the minimal correction; `security_barrier` also changes predicate evaluation order and can affect plan choice. §9.1b alone closes the path |
| 3 | anon/authenticated still hold DML on **15 base tables** with RLS as the only brake (§9.1) | Blueprint §7.4 decision, unchanged; Phase 3.3 already flagged `storage_egress_logs` (L421) and Phase 3.1 flagged the same class (L229) |
| 4 | No `service_role` grants exist anywhere in `0009` | Carried from Phase 3.4 §4.4 — the writer role's sequence privilege question is still open, pending the target probe |
| 5 | Supabase `ALTER DEFAULT PRIVILEGES` may re-grant privileges on new objects | U-10. For these two views the ordering already protects us: `0006` creates them (so any default grant lands there) and §9.1b revokes later in the same run. §7.1/§7.2 confirm the net state rather than assuming it. What stays open is the *general* U-10 risk for objects created after `0009` (e.g. `../deferred/9001`) |
| 6 | The two §9.2 comment defects recorded in Phase 3.4 §4.5 (now **L200** "sequence privileges were never exported" and **L203** "Verified … and granted minimally") | Still unfixed. They are comment-only and unrelated to this brief's scope; Phase 3.4 recommended them for a documentation pass that has not been authorised yet |

---

## 9. Method self-disclosure

1. **I made my own comment's line references stale while editing.** The §9.1b note first cited the surviving view
   `SELECT` grants as "L61, L65, L133, L137"; the very next edit (splitting a §9.1 comment line) shifted them by +1, and a
   later one shifted them again. Rather than re-pin new numbers, the references were rewritten to identify the statements
   by text (`GRANT SELECT ON public.public_*`) so they cannot rot. Every `0009` anchor quoted in this report was
   **re-measured after the last SQL edit**: file title L13 · §9.1 header L15-L20 · §9.1 grants L21-L161 · view grants
   L61-L68 / L133-L140 · analytics `SELECT` L89-L91 · §9.1b L163-L194 with the statement at **L195-L197** · §9.2 L199
   (defective comments L200 / L203, commented candidate grants L205-L206) · §9.3 L208 · §9.4 L226 (COUNT NOTE 2
   L240-L243, 11 function revokes L244-L254) · §9.5 L256, `setval` L259-L260 · 260 lines total.
2. **The reviewer's second object is not what the framing implied.** Their statement covers
   `public_software_releases` alongside `public_vendors`, and the "simple view over …" description is true of
   `public_vendors` (single table, auto-updatable ⇒ the escalation is live) but **false** of `public_software_releases`,
   which joins `software_releases` to `products` and therefore rejects DML today. I verified both definitions instead of
   carrying the framing over, because the honest severity differs: one live escalation plus one latent trap. The
   *correction* is unchanged and remains the right call for both; §9.1b records the accurate reasoning.
3. `grep`-level counting of `^REVOKE` would have produced "12 revokes" and looked like confirmation of U-9's
   12-exposed-functions story. Caught by parsing objects/privileges instead of counting lines; hence COUNT NOTE 2.
4. `Get-ChildItem -Path <dir1> <dir2> -Filter` and .NET `[IO.File]` calls with relative paths both failed in PowerShell
   5.1 (positional-parameter error; .NET CWD ≠ shell CWD). Re-run with `-LiteralPath` + absolute paths; every byte figure
   above was produced that way.
5. The bulk `git status` output contains **pre-existing unrelated working-tree changes** (deleted `apps/web/qa-assets/**`,
   modified app files, two untracked `apps/web/lib/download/*` files). None were touched, staged, restored or committed.

---

## 10. Recommendation

**READY FOR CONTROLLED SUPABASE TEST**, with §7 added to the test script as a hard gate, and U-15 open until it passes.
Static applicability of this phase's change: **PASS**. Runtime denial: **REQUIRES RUNTIME VERIFICATION** — it is not
claimable from an unapplied package, and no migration was applied here.
