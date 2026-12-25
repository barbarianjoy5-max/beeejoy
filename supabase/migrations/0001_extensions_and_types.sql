-- ============================================================================
-- BEESOFT  InsForge -> Supabase migration package
-- STATUS: PREPARED LOCALLY. NOT EXECUTED AGAINST ANY DATABASE.
-- Source of truth: live export in supabase/audit/ (Phase 1.5), NOT migrations/.
-- Blueprint: supabase/audit/PHASE-2.5-MIGRATION-BLUEPRINT.md
-- Blockers: supabase/migrations/UNRESOLVED-ITEMS.md
-- Every statement below is derived from a named artifact; nothing is invented.
-- ============================================================================
-- FILE 0001 - Extensions and custom enum types.
-- MUST run first: enum types are column types in 0003 and return types in 0005.

-- ---- Default ACL hardening (MUST precede 0003) (N15/U-16) ----------------
-- Verified on the target: the public-schema default privileges for the migration role hand
-- MAINTAIN, REFERENCES, TRIGGER and TRUNCATE to anon and authenticated on every table it creates.
-- This is the first executable statement in the package for that reason: ALTER DEFAULT PRIVILEGES
-- affects future objects only and never rewrites an existing ACL, so it has to run before 0003
-- creates anything. PostgREST issues SELECT/INSERT/UPDATE/DELETE only, so none of the four is needed
-- by the app roles - and on a role whose key ships in a public bundle, they are direct-SQL surface.
-- SELECT/INSERT/UPDATE/DELETE defaults are deliberately NOT touched here; the intended DML set is
-- granted explicitly in 0009 9.1 and revoked again only for the two public views in 9.1b.
-- FOR ROLE postgres is the verified migration execution role, so this covers everything the package
-- creates. Objects created by some other role (supabase_admin, a dashboard SQL editor session)
-- keep their own defaults and are out of reach of this statement - see the probe in UNRESOLVED-ITEMS.md.
-- The existing 20 tables are cleaned up in 0009 9.9; this statement stops the leak at the source.
-- MAINTAIN is a PostgreSQL 17 privilege (target verified 17.12). On 16 or below it must be dropped
-- from the list, or the statement fails with an unrecognized privilege type.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM anon, authenticated;

-- ---- Extensions (source: 09-extensions.json) ----------------------------
-- plpgsql 1.0 (pg_catalog): language, preinstalled on Supabase - intentionally omitted.
-- pg_stat_statements 1.10 (monitoring): Supabase platform-managed - intentionally omitted.
-- pg_cron 1.6 (pg_catalog): Supabase enables this per-project via dashboard; creating it
--     here would fail or fight the platform - see UNRESOLVED-ITEMS.md U-3.
-- http 1.7 (public): installed on InsForge but referenced by ZERO app function/policy
--     body (verified grep over 26-app-functions.sql + 27-policies.sql) - omitted; see U-3.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;  -- needed by verify_manual_payment, gen_random_uuid defaults
CREATE EXTENSION IF NOT EXISTS vector    WITH SCHEMA public;  -- installed on InsForge; kept for parity

-- ---- Enum types ---------------------------------------------------------
-- WARNING (NOT ACCESSIBLE): the live label set was never exported - 25 emits no CREATE
-- TYPE and 03-columns.json carries no udt_name. The labels below are copied verbatim
-- from the tracked migration migrations/20261209173000_download-sources.sql:8 and :20.
-- Verify against live pg_enum BEFORE applying; a label added ad hoc on InsForge would be
-- silently lost here. See UNRESOLVED-ITEMS.md U-2.
CREATE TYPE public.download_provider AS ENUM (
    'insforge_storage',
    'vercel_blob',
    'google_drive',
    'mega',
    'pixeldrain',
    'gofile',
    'up4ever',
    'custom_url'
);
CREATE TYPE public.download_source_status AS ENUM (
    'active',
    'inactive',
    'error'
);
-- NOTE: the label 'insforge_storage' names the source platform. It is preserved verbatim
-- because inventing or renaming a live value is out of scope. Decision pending: U-2.
