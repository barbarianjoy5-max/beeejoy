-- ============================================================================
-- BEESOFT  InsForge -> Supabase migration package
-- STATUS: PREPARED LOCALLY. NOT EXECUTED AGAINST ANY DATABASE.
-- Source of truth: live export in supabase/audit/ (Phase 1.5), NOT migrations/.
-- Blueprint: supabase/audit/PHASE-2.5-MIGRATION-BLUEPRINT.md
-- Blockers: supabase/migrations/UNRESOLVED-ITEMS.md
-- Every statement below is derived from a named artifact; nothing is invented.
-- ============================================================================
-- Execution context is pinned so unqualified object names from the export
-- (25-full-schema-export.sql) resolve exactly as they did on InsForge.
SET search_path TO public, pg_temp;

-- FILE 9001 - DEFERRED. NOT part of the base 0001-0009 sequence.
-- This file sits in supabase/deferred/, deliberately OUTSIDE supabase/migrations/, because the
-- Supabase CLI applies EVERY .sql file in supabase/migrations/ in lexicographic order and offers
-- no ignore mechanism. While 9001 lived there, its trigger was created during the base schema push
-- (Phase 3.1, finding F-1) and 0009 depended on its function (finding F-2). Both are now closed:
-- the base package is self-contained, and nothing here runs unless a human runs it.
-- APPLY ONLY AFTER: (a) GoTrue user rows are created, (b) public.profiles is backfilled,
--              (c) 9003 has proven auth.uid() behaviour on Supabase.
-- Reason 1: the live trigger is AFTER INSERT, so a failing handle_new_user() cannot stop
--           user creation - running it during the backfill produces orphan users and
--           ON CONFLICT no-ops. Verified in 30-app-triggers.sql line 5.
-- Reason 2: whether a customer-owned migration may create a trigger on auth.users at all
--           was NOT verifiable from the exports -> UNRESOLVED-ITEMS.md U-1 / U-6.
-- Consequence to verify afterwards: count(public.profiles) must equal count(auth.users) = 11.

-- ---- handle_new_user() : REWRITTEN for the GoTrue schema (blueprint 9.4) ----
-- Live InsForge body reads NEW.profile->>'name' and NEW.metadata->>'name'. Neither column
-- exists in Supabase auth.users; the equivalent is raw_user_meta_data. Everything else is
-- preserved, including the verified security property that the role is hardcoded, so auth
-- metadata can never escalate a user to admin/vendor.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      ''
    ),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;

-- ---- Post-function hardening (moved here from 0009_grants.sql, Phase 3.2 finding F-2) ----
-- 13-grants-functions.json shows PUBLIC holds EXECUTE on handle_new_user() on the live project, so
-- PostgREST exposes it as an anon-callable RPC. 0009 used to revoke this before the function
-- existed, which aborted the base sequence; the revoke now runs immediately after the definition it
-- protects. Keep it attached: creating the function without revoking PUBLIC re-opens the exposure.
REVOKE ALL ON FUNCTION public.handle_new_user FROM PUBLIC;

-- Source: 30-app-triggers.sql line 5 (AFTER INSERT, not BEFORE - corrected in Phase 1.5).
-- Idempotency (Phase 3.2 finding F-5): PostgreSQL has no CREATE TRIGGER ... IF NOT EXISTS, so the
-- trigger is dropped first. Without this, a re-run - or a Supabase project that already ships its
-- own on_auth_user_created - aborts with "trigger ... for relation \"auth.users\" already exists".
-- DROP TRIGGER IF EXISTS is safe on a fresh project (it is a no-op when nothing is there).
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
