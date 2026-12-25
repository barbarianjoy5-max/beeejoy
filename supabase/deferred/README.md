# Deferred steps — `supabase/deferred/`

**Status: prepared locally. Nothing in this folder has been executed against any database.**

This directory is **not** a migration folder. It exists because of Phase 3.1 finding **F-1**: the
Supabase CLI applies *every* `.sql` file it finds in `supabase/migrations/`, in lexicographic order,
and provides no ignore/exclude mechanism. While these four files lived there, their `9xxx` names were
only a **convention** — `supabase db push` would have created the `on_auth_user_created` trigger
during the base schema push, before any user had been migrated. Moving them here makes the separation
**structural**: `supabase/deferred/` is outside the CLI's fixed scan path, so no automatic run can
reach these files. They execute only when a human copies a statement out of them and runs it.

> Additional measured fact: this repository contains **no `supabase/config.toml`** (verified:
> `supabase/` holds only `audit/`, `deferred/`, `migrations/`). The Supabase CLI therefore cannot
> push anything at all until `supabase init` + `supabase link` are run against a chosen project.
> Do not treat that as the safety mechanism — the directory separation above is. Do not "fix" the
> missing config as part of applying this package.

---

## The four files

| File | Kind | Executable statements as written | Gate before applying |
|---|---|---|---|
| `9001_deferred_auth_trigger.sql` | **Writes schema + privileges** | 1 `SET`, 1 `CREATE FUNCTION`, 1 `REVOKE`, 1 `DROP TRIGGER IF EXISTS`, 1 `CREATE TRIGGER` | Base sequence applied · GoTrue users created · `public.profiles` backfilled · `9003` closed over HTTP (U-1, U-6) |
| `9002_unresolved_policies.sql` | **Quarantine** — 100 % commented, 0 executable | none | Owner must first pick option A / B / C for U-7 |
| `9003_verify_auth_uid.sql` | **Read-only probes** | only sections 1, 5, 6; sections 2–4 are commented HTTP instructions | Immediately after `0001`–`0009`, **before** `9001` |
| `9004_verify_schema_parity.sql` | **Read-only probes** | yes | After the base sequence; re-run after `9001` |

Phase 3.2 moved all four with their bytes intact (SHA-256 verified before and after the move). Only
`9001` and `9003` were then edited, and only for the repairs listed below.

---

## Execution order

```text
0001 .. 0009            (supabase/migrations/)      base schema; self-contained w.r.t. this folder
        |
9004                    (read-only)                 object census matches supabase/audit/
        |
9003                    (read-only, over HTTP)      auth.uid() / JWT-claim behaviour PROVEN
        |
 U-1, U-1b, U-4 CLOSED? ---|no---> stop, record findings in UNRESOLVED-ITEMS.md, do not proceed
        |yes
9001                    (writes)                    handle_new_user() + REVOKE + trigger
        |
backfill / create users -> assert count(public.profiles) == count(auth.users) == 11
        |
9004 again              (read-only)                 triggers now 8, functions now 21
        |
U-7 decision -> un-comment ONE option in 9002, apply it, record the option chosen
```

`9001` is the only file **in this folder** that touches `auth.*`, and the only one that **writes**.

### What "self-contained" means here (corrected in Phase 3.3.1)

The earlier wording on line 38 — "no `auth.*` contact" — was **wrong** and is replaced. The base sequence
**does** depend on the `auth` schema; what it does not do is run DDL against it. Measured on
executable statements only (comment lines excluded):

| Base dependency on `auth` | Count | Where |
|---|---|---|
| `FOREIGN KEY … REFERENCES auth.users(id)` | **10** | `0004_constraints_and_indexes.sql` L112, L114, L118-L120, L126, L130-L131, L135, L137 |
| `auth.uid()` call sites | **35** | `0003` × 2 (`is_admin`, `is_vendor`), `0005` × 9 (8 functions), `0008` × 24 (22 policies) |
| DDL **on** an `auth` table (`CREATE TRIGGER ON auth.…`) | **0** | only `../deferred/9001` L68-L69, which is why it is deferred |
| References to `system.`, `storage.`, `net.`/`http.`, `dblink`, `project_admin` | **0** | whole base package |

Consequence for the order above: applying `0001`–`0009` requires the target `auth.users` to exist, to have
a unique key on `id`, and the applying role to hold `REFERENCES` on it — none of which can be settled
offline. That prerequisite is registered as **U-1b** in
[`../migrations/UNRESOLVED-ITEMS.md`](../migrations/UNRESOLVED-ITEMS.md) and is **not** marked verified.
`9001` remains gated as described: it is the step that adds the last row of the table above.

---

## How to run them (no tool does this for you)

`supabase db push` will not see these files, which is the point. Apply them deliberately:

- **Supabase Studio → SQL Editor**, one file at a time, pasting a section at a time so a failure is
  attributable to a single statement; or
- **`psql -f supabase/deferred/9001_deferred_auth_trigger.sql`** against the session role that owns
  `public` — note this needs cross-schema rights on `auth.users`, which is exactly the unproven
  assumption U-6. If the `CREATE TRIGGER` is refused, stop and record it; do not escalate privileges.

Never run these files through a re-added `supabase/migrations/` path. If you need them in the CLI
history, that is a decision to be written into `UNRESOLVED-ITEMS.md` first, not a convenience.

---

## What Phase 3.2 changed inside these files

**`9001`** (findings F-1, F-2, F-5):

1. Header rewritten to state the directory separation and why the old naming convention was unsafe.
2. `REVOKE ALL ON FUNCTION public.handle_new_user FROM PUBLIC;` was **moved here from
   `../migrations/0009_grants.sql`**, where it referenced a function the base sequence never creates.
   It now sits immediately after the `CREATE FUNCTION` it protects. The exposure stays closed; only
   the order changed. `0009` §9.4 now issues 11 revokes instead of 12.
3. `DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;` added before `CREATE TRIGGER`, because
   PostgreSQL has no `CREATE TRIGGER ... IF NOT EXISTS`. Without it, a re-run — or a project that
   already ships its own `on_auth_user_created` — aborts with *relation already exists*.

Function body, the hardcoded `'customer'` role, `ON CONFLICT (id) DO NOTHING`, the trigger timing
(`AFTER INSERT`), and `SET search_path` are byte-for-byte as approved in Phase 3.

**`9003`** (finding F-6):

A **METHODOLOGY WARNING** header replaced the old "run these as each role" instruction, and sections
2, 3 and 4 became commented HTTP instructions rather than executable `SELECT`s. The reason: running
this file as the migration role cannot prove anon/authenticated behaviour, for three independent
reasons — the migration role is owner-like and effectively bypasses RLS, no SQL Editor session ever
sets `request.jwt.claims` (so `auth.uid()` is NULL for a trivial reason), and `SET ROLE anon` changes
`current_user` without minting a JWT. Section 5 additionally carries an evidence-strength note: in a
SQL Editor it proves assumption **A2 only**, never A1 or A3.

**No section of `9003` has been run. No result in it is recorded as passed. U-1, U-4 and U-6 remain
OPEN.** The only valid evidence for sections 2–4 is a real HTTP request through PostgREST made with
the corresponding key, with the key recorded next to the result.

**`9002`, `9004`** — moved, contents untouched.

---

## Standing rules

- Do not move any file from here back into `supabase/migrations/`.
- Do not un-comment `9002` without choosing an option and writing the choice into
  `../migrations/UNRESOLVED-ITEMS.md` (U-7).
- Do not create `supabase/config.toml`, link a project, or run `supabase db push` as part of a
  documentation or repair change.
- The admin UUID `e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d` appears in **0 of the 4 `.sql` files** here (it
  lives in `../migrations/0003_tables.sql` §3.2 and `0005_app_functions.sql`) and must not be
  introduced into this folder.
