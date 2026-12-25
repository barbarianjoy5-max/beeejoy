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

-- FILE 0002 - The one helper that MUST exist BEFORE the tables in 0003.
--   analytics_dhaka_day : IMMUTABLE, required by the two GENERATED columns in 0003.
-- This file holds exactly one function (Phase 3.2, finding F-4). is_admin() and is_vendor()
-- moved to SECTION 3.2 at the end of 0003_tables.sql, because both read public.profiles, which
-- does not exist yet at this point in the sequence. They were not put in a 0003b_-style file:
-- directory collation disagrees between the Windows shell, .NET culture comparison and ordinal
-- comparison, so only same-file ordering is guaranteed. analytics_dhaka_day() must stay HERE: the
-- generated columns in 0003 need an existing IMMUTABLE function, so it cannot move after the tables.
-- Source: 08-functions-app.json -> .def (live pg_get_functiondef), reproduced verbatim.

-- ---- analytics_dhaka_day (verbatim from 08-functions-app.json) ----
CREATE OR REPLACE FUNCTION public.analytics_dhaka_day(p_instant timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT DATE '1970-01-01' + FLOOR((EXTRACT(EPOCH FROM p_instant) + 21600) / 86400)::int;
$function$
;

-- is_admin() and is_vendor() are defined in 0003_tables.sql, SECTION 3.2 (after public.profiles).
-- They were removed from this file for creation-order reasons only. Their definitions, the
-- SECURITY DEFINER / STABLE attributes, the pinned search_path, the predicates and the verified
-- admin UUID are unchanged; no security logic was weakened or altered here.

