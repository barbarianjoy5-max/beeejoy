-- ============================================================================
-- BEESOFT  InsForge -> Supabase migration package
-- STATUS: PREPARED LOCALLY. NOT EXECUTED AGAINST ANY DATABASE.
-- Source of truth: live export in supabase/audit/ (Phase 1.5), NOT migrations/.
-- Blueprint: supabase/audit/PHASE-2.5-MIGRATION-BLUEPRINT.md
-- Blockers: supabase/migrations/UNRESOLVED-ITEMS.md
-- Every statement below is derived from a named artifact; nothing is invented.
-- ============================================================================
-- FILE 9004 - Schema parity probe. READ-ONLY. Expected values are the verified counts
-- from supabase/audit/. Any mismatch means the package was applied incompletely.

-- Expect: tables=20 columns=215 constraints=103 indexes=80 views=2 functions=21
--         policies=45(+1 quarantined) triggers=7(+1 deferred) enums=2 sequences=2
SELECT
  (SELECT count(*) FROM pg_tables WHERE schemaname='public')                       AS tables_expect_20,
  (SELECT count(*) FROM information_schema.columns
     WHERE table_schema='public' AND table_name IN
       (SELECT tablename FROM pg_tables WHERE schemaname='public'))                 AS columns_expect_215,
  (SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
     WHERE n.nspname='public')                                                     AS constraints_expect_103,
  (SELECT count(*) FROM pg_indexes WHERE schemaname='public')                       AS indexes_expect_80,
  (SELECT count(*) FROM information_schema.views WHERE table_schema='public')       AS views_expect_2,
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public' AND p.prokind='f'
       AND p.oid NOT IN (SELECT objid FROM pg_depend WHERE deptype='e'))            AS functions_expect_21,
  (SELECT count(*) FROM pg_policies WHERE schemaname='public')                      AS policies_expect_45,
  (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
     JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname IN ('public','auth') AND NOT t.tgisinternal)                 AS triggers_expect_7_or_8,
  (SELECT count(DISTINCT t.typname) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
     WHERE n.nspname='public' AND t.typtype='e')                                  AS enums_expect_2;

-- The single most important check: the export flattens these two columns, so if this
-- returns no rows the generated-column correction (N3) was lost and analytics bucketing
-- is silently wrong. attgenerated = 's' means STORED.
SELECT n.nspname, c.relname, a.attname, a.attgenerated,
       pg_get_expr(d.adbin, d.adrelid) AS generation_expression
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
 WHERE n.nspname = 'public' AND a.attgenerated <> ''
   AND a.attname IN ('click_date','view_date')
 ORDER BY 2, 3;  -- expect exactly 2 rows, both attgenerated = 's'

-- Primary keys must exist even though the export emits none (0 hits for PRIMARY KEY).
SELECT c.relname, i.indexname, i.indexdef FROM pg_indexes i
  JOIN pg_class c ON c.relname = i.tablename
 WHERE i.schemaname = 'public' AND i.indexname LIKE '%_pkey' ORDER BY 1;  -- expect 20 rows
