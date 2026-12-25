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

-- FILE 0007 - Portable application triggers (7).
-- Source: 30-app-triggers.sql lines 6-12. All 7 are BEFORE/AFTER row triggers on
-- public tables whose functions are created in 0002/0005.
-- EXCLUDED, 4 InsForge-specific triggers (30-app-triggers.sql lines 1-4):
--   update_config_updated_at                 ON auth.config
--   update_custom_oauth_configs_updated_at    ON auth.custom_oauth_configs
--   update_email_otps_updated_at              ON auth.email_otps
--   update_oauth_configs_updated_at           ON auth.oauth_configs
--   -> those tables and the system.update_updated_at() function do not exist on
--      Supabase; copying them would abort the migration. Blueprint section 6.2.
-- DEFERRED, 1 trigger: on_auth_user_created (AFTER INSERT ON auth.users) lives in
--      ../deferred/9001_deferred_auth_trigger.sql (moved out of this folder in Phase 3.2, F-1),
--      because it must be created AFTER the user/profile backfill, not before it.
-- Verified trigger census: 10-triggers.json = 43 rows, of which public=7, auth=5,
--      platform/extension-owned=31. Nothing else of ours is missing.

CREATE TRIGGER trg_order_item_guard BEFORE UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION enforce_order_item_guard();
CREATE TRIGGER trg_recalculate_order_total AFTER INSERT OR DELETE OR UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION recalculate_order_total();
CREATE TRIGGER trg_validate_order_item BEFORE INSERT ON public.order_items FOR EACH ROW EXECUTE FUNCTION validate_order_item_data();
CREATE TRIGGER trg_order_update_guard BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION enforce_order_update_guard();
CREATE TRIGGER trg_enforce_single_primary_download BEFORE INSERT OR UPDATE ON public.product_download_sources FOR EACH ROW EXECUTE FUNCTION enforce_single_primary_download();
CREATE TRIGGER trg_profile_update_guard BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION enforce_profile_update_guard();
CREATE TRIGGER trg_vendor_update_guard BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION enforce_vendor_update_guard();
