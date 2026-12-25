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

-- FILE 0003 - All 20 tables, including the 3 that exist only on the live DB.
-- Source: 25-full-schema-export.sql CREATE TABLE lines.
-- Normalisations applied (documented in PHASE-3-PREPARATION-REPORT.md):
--   N1  objects qualified with the public schema
--   N2  sequences moved ABOVE the tables that nextval() them. The export emits them at
--       line 1635, i.e. AFTER the tables, so the export is not replay-safe as written.
--   N3  click_date / view_date restored to GENERATED ALWAYS AS ... STORED. The export
--       flattens them to plain date (0 hits for GENERATED ALWAYS); replaying it would
--       silently break UTC+6 analytics bucketing. Blueprint section 3.
-- Intentionally NOT here: primary keys and CHECK constraints, which the export omits
--       entirely (0 hits for PRIMARY KEY / table-level CHECK). They are in 0004, from
--       04-constraints.json. Not-null and defaults ARE carried by the export.

-- ---- Sequences (06-sequences.json; last_value re-applied in 0009) ----
CREATE SEQUENCE IF NOT EXISTS public.analytics_download_clicks_id_seq START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.analytics_page_views_id_seq START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 NO CYCLE;

-- ---- Tables ----
-- live rows: 11  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.analytics_download_clicks (id bigint NOT NULL DEFAULT nextval('analytics_download_clicks_id_seq'::regclass), visitor_id text, click_id text NOT NULL, product_id uuid, product_slug text NOT NULL, provider text, download_source_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(), click_date date GENERATED ALWAYS AS (analytics_dhaka_day(occurred_at)) STORED);

-- live rows: 378  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.analytics_page_views (id bigint NOT NULL DEFAULT nextval('analytics_page_views_id_seq'::regclass), visitor_id text NOT NULL, page_path text NOT NULL, product_slug text, referrer_domain text, occurred_at timestamptz NOT NULL DEFAULT now(), view_date date GENERATED ALWAYS AS (analytics_dhaka_day(occurred_at)) STORED);

-- live rows: 211  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.analytics_visitors (visitor_id text NOT NULL, first_seen_at timestamptz NOT NULL DEFAULT now(), first_referrer_domain text);

-- live rows: 8  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.categories (id uuid NOT NULL DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL, description text, icon text, display_order integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());

-- live rows: 1  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.free_download_controls (id uuid NOT NULL DEFAULT gen_random_uuid(), is_paused boolean NOT NULL DEFAULT false, paused_by uuid, paused_at timestamptz, pause_reason text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.license_activations (id uuid NOT NULL DEFAULT gen_random_uuid(), license_id uuid NOT NULL, machine_fingerprint text NOT NULL, device_name text, os_info text, host_app_version text, last_ping_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now());

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.licenses (id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, customer_id uuid NOT NULL, product_id uuid NOT NULL, license_key_hash text NOT NULL, key_prefix text NOT NULL, status text NOT NULL DEFAULT 'active'::text, max_activations integer NOT NULL DEFAULT 2, current_activations integer NOT NULL DEFAULT 0, grace_period_days integer NOT NULL DEFAULT 7, expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.manual_payment_submissions (id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, payment_channel text NOT NULL, sender_identifier text NOT NULL, transaction_ref text NOT NULL, receipt_storage_path text, status text NOT NULL DEFAULT 'submitted'::text, reviewed_by uuid, reviewed_at timestamptz, admin_notes text, created_at timestamptz NOT NULL DEFAULT now());

-- live rows: 6  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.membership_payments (id uuid NOT NULL DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL, user_id uuid NOT NULL, plan text NOT NULL, amount_bdt numeric NOT NULL, currency text NOT NULL DEFAULT 'BDT'::text, reference text NOT NULL, invoice_id text, gateway_txn_id text, status text NOT NULL DEFAULT 'pending'::text, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz, reviewed_by uuid, reviewed_at timestamptz, admin_notes text, checkout_url text, checkout_claimed_at timestamptz, checkout_url_at timestamptz, duration_value integer, duration_unit text, activated_at timestamptz, expires_at timestamptz);

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.order_items (id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, product_id uuid NOT NULL, release_id uuid, vendor_id uuid NOT NULL, unit_price_cents integer NOT NULL, vendor_payout_cents integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.orders (id uuid NOT NULL DEFAULT gen_random_uuid(), order_number text NOT NULL, customer_id uuid NOT NULL, total_amount_cents integer NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'BDT'::text, payment_method text NOT NULL, status text NOT NULL DEFAULT 'pending_payment'::text, notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 0  (00-metadata.json)
-- TYPE REPAIR (Phase 3.2, finding F-3). The export wrote information_schema.columns.data_type
-- verbatim, so both enum columns arrived as that view's generic composite/enum descriptor WORD rather
-- than a type name. The word is not a type: this CREATE TABLE would abort with a type-does-not-exist
-- error. Full evidence trail in ../audit/PHASE-3.2-REPAIR-REPORT.md (repair R-1).
-- Verified types, taken from the exported catalog and the exported function definitions:
--   provider -> download_provider
--       26-app-functions.sql L653/L681 (= 08-functions-app.json L76/L78): both
--       get_product_download_sources_admin(p_product_id uuid) and ..._public(p_slug text) declare
--       RETURNS TABLE(id uuid, provider download_provider, ..., status download_source_status, ...)
--       and their body is RETURN QUERY SELECT pds.id, pds.provider, ..., pds.status, ...
--       FROM public.product_download_sources pds. RETURN QUERY requires the projected column type
--       to match the declared OUT type, so provider IS download_provider (not inferred by elimination).
--   status  -> download_source_status
--       03-columns.json reports exactly 2 columns package-wide whose data_type is that descriptor, both
--       here. The same row gives status a column_default of "'active'::download_source_status",
--       which names the type outright - direct catalog evidence, no inference involved.
-- Both types are created in 0001_extensions_and_types.sql, which runs before this file.
-- No label was invented and no type was guessed.
CREATE TABLE IF NOT EXISTS public.product_download_sources (id uuid NOT NULL DEFAULT gen_random_uuid(), product_id uuid NOT NULL, provider download_provider NOT NULL, display_name text NOT NULL, priority integer NOT NULL DEFAULT 100, is_primary boolean NOT NULL DEFAULT false, status download_source_status NOT NULL DEFAULT 'active'::download_source_status, config jsonb NOT NULL DEFAULT '{}'::jsonb, direct_download_url text, file_name text, file_size_bytes bigint, checksum_sha256 text, last_verified_at timestamptz, error_message text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 11  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.products (id uuid NOT NULL DEFAULT gen_random_uuid(), vendor_id uuid, category_id uuid, title text NOT NULL, slug text NOT NULL, tagline text, description text, product_type text NOT NULL DEFAULT 'cep_extension'::text, price_cents integer NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'BDT'::text, status text NOT NULL DEFAULT 'draft'::text, thumbnail_url text, screenshots jsonb NOT NULL DEFAULT '[]'::jsonb, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, is_featured boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 11  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.profiles (id uuid NOT NULL, email text NOT NULL, full_name text, avatar_url text, phone text, role text NOT NULL DEFAULT 'customer'::text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.seller_withdrawals (id uuid NOT NULL DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL, amount_bdt numeric NOT NULL, payment_method text NOT NULL, account_number text NOT NULL, account_details jsonb NOT NULL DEFAULT '{}'::jsonb, status text NOT NULL DEFAULT 'pending'::text, rejection_reason text, processed_at timestamptz, processed_by uuid, transaction_reference text, notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 7  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.site_settings (key text NOT NULL, value jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 1  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.software_releases (id uuid NOT NULL DEFAULT gen_random_uuid(), product_id uuid NOT NULL, version_str text NOT NULL, changelog text, storage_path text NOT NULL, file_checksum_sha256 text, file_size_bytes bigint, min_host_version text, max_host_version text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());

-- live rows: 10  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.storage_egress_logs (id uuid NOT NULL DEFAULT gen_random_uuid(), bucket_name text NOT NULL, object_path text NOT NULL, bytes_transferred bigint NOT NULL, product_id uuid, download_source_id uuid, downloaded_by uuid, downloaded_at timestamptz NOT NULL DEFAULT now(), user_agent text, referrer text);

-- live rows: 0  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.storage_quota_alerts (id uuid NOT NULL DEFAULT gen_random_uuid(), bucket_name text NOT NULL, quota_bytes bigint NOT NULL, used_bytes bigint NOT NULL, threshold_percent numeric NOT NULL DEFAULT 70.00, alert_triggered boolean NOT NULL DEFAULT false, alert_sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- live rows: 5  (00-metadata.json)
CREATE TABLE IF NOT EXISTS public.vendors (id uuid NOT NULL DEFAULT gen_random_uuid(), user_id uuid NOT NULL, store_name text NOT NULL, slug text NOT NULL, bio text, status text NOT NULL DEFAULT 'pending'::text, commission_rate numeric NOT NULL DEFAULT 15.00, payout_info jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), cover_url text, membership_plan text NOT NULL DEFAULT 'basic'::text, product_limit integer NOT NULL DEFAULT 999, whatsapp_enabled boolean NOT NULL DEFAULT true, profile_picture_enabled boolean NOT NULL DEFAULT true, cover_photo_enabled boolean NOT NULL DEFAULT true, product_priority integer NOT NULL DEFAULT 0, showcase_enabled boolean NOT NULL DEFAULT false, downloadable_enabled boolean NOT NULL DEFAULT true, membership_activated_at timestamptz, membership_expires_at timestamptz, free_basic_status text NOT NULL DEFAULT 'inherit'::text);

-- ============================================================================
-- SECTION 3.2 - Security helpers, moved here from 0002_helper_functions.sql
--               (Phase 3.2, finding F-4).
--
-- WHY HERE. is_admin() is LANGUAGE sql and its body reads public.profiles. PostgreSQL parses an
-- SQL-language body at CREATE FUNCTION time under the default check_function_bodies = on, so the
-- function must not be created before the table. Phase 3.1 could not settle that semantics
-- offline, so the order is made PROOF-BOUND instead of filename-dependent: these two definitions
-- sit in the same file, after the CREATE TABLE above. A separate 0003b_/0003z_ file was tried and
-- rejected - Windows directory enumeration, .NET String.CompareTo (culture) and CompareOrdinal
-- (what the Go/CLI tooling uses) disagree on where a letter-suffixed name falls relative to
-- "0003_tables.sql", so no suffix is safe. Integers 0001-0009 sort identically under all three.
--
-- WHAT DID NOT CHANGE. Both definitions are reproduced verbatim from 08-functions-app.json -> .def
-- (live pg_get_functiondef): same LANGUAGE, same STABLE volatility, same SECURITY DEFINER, same
-- pinned search_path, same predicates, and the same verified admin UUID
-- e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d. The single-row admin restriction is preserved exactly;
-- nothing here widens or narrows it. analytics_dhaka_day() deliberately STAYS in 0002, because the
-- GENERATED columns above require an existing IMMUTABLE function.
--
-- STILL UNPROVEN (do not treat this section as verified): auth.uid() on Supabase is assumed
-- equivalent to InsForge's, which no export can show - run ../deferred/9003_verify_auth_uid.sql
-- through PostgREST (U-1). is_admin() is called by 31 of the 45 policies in 0008; if auth.uid()
-- misbehaves those 31 policies DENY rather than over-grant, i.e. the failure direction is
-- fail-closed. is_vendor() is referenced by 0 policies and kept only for parity (U-6).
-- ============================================================================

-- ---- is_admin (verbatim from 08-functions-app.json; relocated, not modified) ----
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND id = 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'::uuid
          AND role = 'admin'
    );
$function$
;

-- ---- is_vendor (verbatim from 08-functions-app.json; relocated, not modified) ----
CREATE OR REPLACE FUNCTION public.is_vendor()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('vendor', 'admin')
  );
END;
$function$
;

