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

-- FILE 0006 - The 2 views. Source: 29-views.sql (definitions also in 07-views.json).
-- Normalisation N4: the export terminates each definition with a double semicolon (";;"),
-- which produces a stray empty statement. Collapsed to a single ";" below.
-- Verified platform-neutral: plain projections over live tables, no auth/storage refs.

-- public_software_releases
CREATE OR REPLACE VIEW public.public_software_releases AS
 SELECT sr.id,
    sr.product_id,
    sr.version_str,
    sr.changelog,
    sr.file_checksum_sha256,
    sr.file_size_bytes,
    sr.min_host_version,
    sr.max_host_version,
    sr.is_active,
    sr.created_at
   FROM (software_releases sr
     JOIN products p ON ((p.id = sr.product_id)))
  WHERE ((sr.is_active = true) AND (p.status = 'published'::text));

-- public_vendors
CREATE OR REPLACE VIEW public.public_vendors AS
 SELECT vendors.id,
    vendors.store_name,
    vendors.slug,
    vendors.bio,
    vendors.cover_url,
    vendors.created_at
   FROM vendors
  WHERE (vendors.status = 'active'::text);

