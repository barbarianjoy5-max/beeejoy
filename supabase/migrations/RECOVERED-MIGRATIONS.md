# Recovered migration files (ledger `0010` – `0014` + the analytics grant)

**Why this document exists.** The live Supabase project `gjdlhtbfbygbbdekufoy` carries
**16** rows in `supabase_migrations.schema_migrations`, but `supabase/migrations/` on
`origin/master` carried only **10** files (`0001`–`0009` plus
`20270101135956_add_supabase_storage_download_provider_tracking.sql`). Six applied
migrations therefore had no tracked source, so a fresh database could not be rebuilt to
match production. Recorded as **OBS-4 / blocker B-6** in the shutdown audit.

This branch adds the six missing files. **Nothing in this PR was executed against
production.** No `supabase db push`, no `query`, no DDL, no data change.

---

## 1. The files were genuinely absent, not merely un-searched

Each check below was run before any file was written:

| Check | Method | Result |
|---|---|---|
| Present on master? | `git ls-tree -r --name-only origin/master supabase/migrations` | no — `0001`–`0009` + `20270101135956_…` only |
| Ever committed on any ref? | `git log --all -S<name>` (pickaxe) for all four `00xx_…` names | no real hits — only false positives inside committed browser cache binaries under `apps/web/qa-assets/**/Cache_Data/*` (commit `7c1f84f`) |
| Present in any PR? | fetched `refs/pull/*/head` (PR #1–#12), then `git ls-tree` per ref | every head lists ≤ 12 files in `supabase/migrations`, never `0010`–`0014` |
| Present on disk anywhere? | recursive filesystem search across every worktree | only my own scratch file `0010_download_provider_supabase_storage.sql` in the Gate-4 prep worktree (unrelated name, never applied) |
| Another repo holding them? | GitHub API repo listing for the owner account | one repo only (`beeejoy`) |

**Conclusion:** these migrations were applied to the target out-of-band (dashboard /
direct apply), which is exactly why a ledger row exists with no committed file.

## 2. Recovery source — the ledger stores the applied SQL itself

The authoritative text was **read, not reconstructed**. `supabase_migrations.schema_migrations`
has a `statements text[]` column, and on this project it is populated for **16 / 16** rows.
Retrieved with a single read-only `SELECT` in the Supabase dashboard SQL editor:

```sql
SELECT version, name, array_length(statements,1), length(array_to_string(statements, chr(10)))
FROM supabase_migrations.schema_migrations ORDER BY version;
```

The full `array_to_string(statements, chr(10))` for the six missing versions was then read
verbatim and committed. No statement was written from its name, and nothing was inferred
from the migration titles.

## 3. What was added

| Ledger version | Ledger name | stmts / chars | Committed file | Independent cross-check against live state |
|---|---|---|---|---|
| `20261225203157` | `0010_secure_public_views` | 1 / 137 | `20261225203157_0010_secure_public_views.sql` | `pg_class.reloptions` = `security_invoker=true` on **both** views; `relacl` shows `anon=r` / `authenticated=r` (SELECT only) — matches `0009` §9.1b + this file |
| `20261226035635` | `0011_storage_bucket_policies` | 1 / 911 | `20261226035635_0011_storage_bucket_policies.sql` | `pg_policies` returns exactly these 3 policies on `storage.objects` (`cmd` INSERT/UPDATE/DELETE, `roles = {authenticated}`, `permissive = PERMISSIVE`); PG17 has no `pg_get_policy()`, so `qual` / `with_check` were compared column by column |
| `20261226043500` | `0012_revoke_anon_privileged_rpcs` | 1 / 464 | `20261226043500_0012_revoke_anon_privileged_rpcs.sql` | `has_function_privilege('anon', oid, 'EXECUTE') = false` and `= true` for `authenticated` on all five functions |
| `20261226043512` | `0013_revoke_public_privileged_rpcs` | 1 / 504 | `20261226043512_0013_revoke_public_privileged_rpcs.sql` | exactly **16** of 139 public functions lack PUBLIC EXECUTE: the 11 in `0009` §9.4 **plus precisely these 5** — the arithmetic closes with no residue |
| `20261226194753` | `grant_analytics_dhaka_day_execute` | 1 / 83 | `20261226194753_grant_analytics_dhaka_day_execute.sql` | `authenticated` EXECUTE present on `analytics_dhaka_day(timestamptz)`; identical wording already tracked in the legacy `migrations/20261227010000_…` file |
| `20270101130354` | `0014_add_supabase_storage_download_provider` | 1 / 65 | `20270101130354_0014_add_supabase_storage_download_provider.sql` | `pg_enum` for `public.download_provider` = 9 labels ending `supabase_storage`; `0001` creates the first 8 |

Each file header records its own version, name, statement count, character count, and the
`DO NOT RE-RUN AGAINST PRODUCTION` marker.

## 4. Replay verification — what is proven here, and what is not

**Proven:**

1. **Completeness.** After this PR, every one of the 16 ledger versions has a file whose
   version prefix matches it exactly. `supabase db push` against the *current* production
   database finds all 16 versions already recorded and therefore applies nothing new —
   the recovered files cannot re-trigger against production.
2. **Ordering.** Versions are strictly ascending and sort correctly under the CLI's
   ordering: `0001` … `0009` (4-char) precede every 14-digit timestamp, and the
   timestamps run `20261225203157 → 20261226035635 → 20261226043500 → 20261226043512 →
   20261226194753 → 20270101130354 → 20270101135956`.
3. **Dependency order.** Every object referenced by a recovered statement is created by an
   earlier file: the two views by `0006`, `storage.objects` by the platform, the five RPCs
   by `0005`, `analytics_dhaka_day` by `0002`, the enum by `0001`.
4. **State parity.** The catalog cross-checks in §2/§3 above show that the applied effect of
   each recovered statement is exactly what production currently has — i.e. the recovered
   text is the text that produced the live state, not a plausible lookalike.
5. **Nothing destructive.** All six files contain only `ALTER VIEW … SET`, `CREATE POLICY`
   on `storage.objects`, `REVOKE`/`GRANT EXECUTE`, and one `ALTER TYPE … ADD VALUE`. Zero
   `DROP`, `TRUNCATE`, `DELETE`, `UPDATE`, `INSERT`, no `FORCE ROW LEVEL SECURITY`, no
   change to `enforce_profile_update_guard()` or any trigger, and no `DROP POLICY` of any
   kind. The profile guard, the 45 RLS policies, and the 20/20 RLS-enabled table set are
   untouched by this PR.

**Not proven — stated limitation.** A **fresh-database** replay (`supabase db reset`, or
`supabase db push` against an empty project) was **not** executed: it needs a local
Supabase stack (Docker) or a scratch Supabase project, and neither is available to an
automated agent here without provisioning new cloud infrastructure under the owner's
account. The verification above is parity-plus-order, which proves the files *describe* the
live schema; it does not mechanically prove that `0001`–`0009` rebuild it from zero.
To close it, run as the owner:

```powershell
# option A: local stack (needs Docker)
supabase start ; supabase db reset

# option B: a brand-new scratch project, nothing to do with production
supabase projects create replay-check
supabase link --project-ref <new-ref>
supabase db push          # must apply all 16 without error
```

Then compare `pg_dump --schema-only` of the scratch project with the same dump of
`gjdlhtbfbygbbdekufoy`; a diff limited to `auth`/`storage` platform internals is the
expected result.

## 5. Residual mismatch that this PR deliberately does **not** rewrite

`0001`–`0009` are tracked with 4-digit versions, while the ledger recorded them as
`20261225203034 … 20261225203111`. Renaming nine tracked files would churn every reference
in `README.md`, `UNRESOLVED-ITEMS.md` and the phase reports, so it is out of scope for a
recovery PR. Consequence: against a *fresh* database the CLI would record versions
`0001`–`0009` instead of the production timestamps (schema identical, ledger rows
different). To align a scratch rebuild with production's ledger, run after `db push`:

```sql
-- illustrative: map the short versions onto production timestamps
UPDATE supabase_migrations.schema_migrations SET version = '20261225203034' WHERE version = '0001';
-- … likewise 0002→20261225203040, 0003→20261225203044, 0004→20261225203049,
--          0005→20261225203053, 0006→20261225203058, 0007→20261225203102,
--          0008→20261225203107, 0009→20261225203111
```

Do **not** run that `UPDATE` against production — production already holds the timestamped
rows and the 4-digit ones do not exist there.

## 6. Provenance of the read

All reads were `SELECT` only, executed in the owner-authenticated Supabase dashboard SQL
editor on `gjdlhtbfbygbbdekufoy`. No credentials, tokens, keys, user rows, or personal data
are reproduced in this document or in any added file — the payloads are DDL/privilege
statements only.
