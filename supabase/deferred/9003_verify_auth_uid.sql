-- ============================================================================
-- BEESOFT  InsForge -> Supabase migration package
-- STATUS: PREPARED LOCALLY. NOT EXECUTED AGAINST ANY DATABASE.
-- Source of truth: live export in supabase/audit/ (Phase 1.5), NOT migrations/.
-- Blueprint: supabase/audit/PHASE-2.5-MIGRATION-BLUEPRINT.md
-- Blockers: supabase/migrations/UNRESOLVED-ITEMS.md
-- Every statement below is derived from a named artifact; nothing is invented.
-- ============================================================================
-- FILE 9003 - auth.uid() compatibility probe. READ-ONLY: SELECT statements only.
-- Purpose: the blueprint forbids assuming InsForge auth.uid() == Supabase auth.uid().
-- Sections 1, 5 and 6 below may run in a SQL session; sections 2, 3 and 4 are COMMENTED OUT because
-- they can only be answered over HTTP (see the warning below) and are left as instructions.
-- Run everything after 0001-0009 are applied and while ../deferred/9001 is still withheld.
-- Record the output; the auth.uid()-dependent policies in 0008 are unproven until then.
--
-- METHODOLOGY WARNING (Phase 3.2, finding F-6) - read before running any of this.
-- This file is placed in supabase/deferred/ precisely so that NO tool runs it automatically. If it
-- is executed as the migration role (postgres / supabase_admin), every result below is MEANINGLESS
-- for the question being asked, for three independent reasons:
--   1. The migration role is owner-like and effectively bypasses RLS, so a row count is the TOTAL
--      number of rows, not the number a given API role can see.
--   2. auth.uid() reads the PostgREST GUC request.jwt.claims. No SQL Editor session ever sets that
--      GUC, so auth.uid() returns NULL for a trivial reason that says nothing about GoTrue tokens.
--   3. SET ROLE anon; changes current_user only. It does NOT mint a JWT and does NOT set
--      request.jwt.claims, so it CANNOT prove anon/authenticated behaviour or guard assumption A1.
-- The only valid evidence is a real HTTP request through PostgREST (Supabase REST endpoint) made
-- with each key, or the Supabase client SDK, with the SQL sent as an rpc-free query. Record which
-- key was used next to every result. Until that is done, U-1 and U-4 stay OPEN: nothing in this
-- file may be described as "verified", and no section below is marked as passed.

-- 1. What does the platform actually expose?
SELECT current_user, session_user, auth.uid() AS uid, auth.role() AS claim_role,
       current_setting('request.jwt.claims', true) AS claims_raw;

-- 2. anon context: uid MUST be NULL and profiles must read as 0 rows.
--    RUN VIA HTTP WITH THE anon KEY ONLY. In a SQL Editor this is invalid evidence (see above):
--    the editor has no JWT, so uid is NULL regardless, and the count reflects the owner's view.
--    Expected through PostgREST as anon: count = 0 (every profile policy is admin- or owner-gated).
-- SELECT auth.uid() IS NULL AS anon_uid_is_null;
-- SELECT count(*) AS anon_visible_profiles FROM public.profiles;

-- 3. authenticated context: uid MUST equal the JWT sub and resolve exactly one profile.
--    RUN VIA HTTP WITH A USER JWT ONLY. Not runnable as the migration role: is_admin() would be
--    evaluated with auth.uid() = NULL and return false, which would LOOK like a broken port.
--    Note is_admin() is referenced by 31 of the 45 policies in 0008, so this is the highest-value
--    probe in the file; a false result here silently denies 31 policies (fail-closed, not over-grant).
-- SELECT auth.uid() = (SELECT id FROM public.profiles WHERE id = auth.uid()) AS uid_matches_profile;
-- SELECT is_admin() AS is_admin_for_this_user;  -- expect true only for the admin UUID

-- 4. service_role context: uid expected NULL; confirm the RPCs still work and that a
--    profile UPDATE via service_role is REFUSED by step 2 of the redesigned guard.
--    RUN VIA HTTP WITH THE service_role KEY ONLY.
-- SELECT auth.uid() IS NULL AS service_uid_is_null;
-- then attempt, as service_role, an update that changes profiles.role and expect:
--   ERROR: ... cannot ...  (NOT a silent pin-back)

-- 5. Guard assumptions A1/A2/A3 (U-4): confirm the GUC names behave as the guard expects.
--    A1 PostgREST sets request.jwt.claims for EVERY API request, including service_role.
--    A2 A direct SQL session leaves request.jwt.claims unset (NULL), so v_direct is true.
--    A3 the claim key holding the role is exactly "role".
--    NOTE ON EVIDENCE STRENGTH: run in a SQL Editor this proves A2 only (the negative case: an
--    unset GUC reads back NULL). It cannot prove A1 or A3, which assert what a JWT-bearing PostgREST
--    request puts IN the GUC - repeat the same SELECT over HTTP with each key to close those.
SELECT current_setting('request.jwt.claims', true)      AS a1_claims_present,
       current_setting('request.jwt.claim.role', true)  AS a3_role_claim;

-- 6. Trigger/RPC exposure surface after hardening: functions still callable by anon.
SELECT p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND p.prokind = 'f' ORDER BY 1;
