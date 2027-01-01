-- 0010_secure_public_views — RECOVERED, not regenerated.
--
-- Source of truth: the live migration ledger on Supabase project
-- gjdlhtbfbygbbdekufoy, table supabase_migrations.schema_migrations,
-- row version = 20261225203157, name = 0010_secure_public_views,
-- column `statements` (1 element, 137 characters). The SQL below is that
-- element reproduced byte-for-byte; only this comment block was added.
--
-- Why the file was missing: this migration was applied to the target
-- directly (dashboard / CLI apply), so the ledger row exists while no file was
-- ever committed. `git log --all -S` finds nothing for this name in any branch
-- or PR head. See supabase/migrations/RECOVERED-MIGRATIONS.md for the full
-- provenance and verification record.
--
-- What it does: makes both public views invoker-security, so a read or write
-- through them is evaluated against the *calling* role's privileges and the
-- base-table RLS policies in 0008, instead of the view owner's. This is the
-- second half of the U-15 / PHASE-3.4.1 view-write bypass fix (the DML
-- revocation half lives in 0009 SECTION 9.1b).
--
-- DO NOT RE-RUN AGAINST PRODUCTION. The ledger already carries version
-- 20261225203157, so `supabase db push` skips this file. It exists so that a
-- fresh replay of 0001 -> 20270101135956 reproduces the live schema.

ALTER VIEW public.public_software_releases SET (security_invoker = true);
ALTER VIEW public.public_vendors SET (security_invoker = true);
