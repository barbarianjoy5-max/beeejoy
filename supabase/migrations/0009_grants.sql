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

-- FILE 0009 - Grants (anon / authenticated / service_role), sequence values, function-privilege
-- hardening, view-write hardening, non-DML privilege hardening.

-- ---- 9.1 Table privileges for anon / authenticated (141) ----
-- Source: 12-grants-tables.json. This reproduces the live grant set exactly, including
-- the fact that anon holds INSERT/UPDATE/DELETE on 17 objects (15 tables + the 2 public views)
-- and relies on RLS alone.
-- Tightening that set is a separate decision (blueprint 7.4) and is NOT made here - except
-- for the two public views, whose DML is revoked again in 9.1b below (N14 / U-15), and the four
-- non-DML privileges, removed for these same two roles in 9.9 below (N15 / U-16). 9.1 says nothing
-- about service_role; that role has no row in 12-grants-tables.json and is granted in 9.6-9.8.
-- COUNT NOTE (9.1): 34 of the 39 object/role pairs below are the full D I S U set (136 statements)
-- and 5 are SELECT-only (analytics_download_clicks, analytics_page_views, analytics_visitors,
-- membership_payments, seller_withdrawals - all TO authenticated), giving 141.
GRANT DELETE ON public.categories TO anon;
GRANT INSERT ON public.categories TO anon;
GRANT SELECT ON public.categories TO anon;
GRANT UPDATE ON public.categories TO anon;
GRANT DELETE ON public.free_download_controls TO anon;
GRANT INSERT ON public.free_download_controls TO anon;
GRANT SELECT ON public.free_download_controls TO anon;
GRANT UPDATE ON public.free_download_controls TO anon;
GRANT DELETE ON public.license_activations TO anon;
GRANT INSERT ON public.license_activations TO anon;
GRANT SELECT ON public.license_activations TO anon;
GRANT UPDATE ON public.license_activations TO anon;
GRANT DELETE ON public.licenses TO anon;
GRANT INSERT ON public.licenses TO anon;
GRANT SELECT ON public.licenses TO anon;
GRANT UPDATE ON public.licenses TO anon;
GRANT DELETE ON public.manual_payment_submissions TO anon;
GRANT INSERT ON public.manual_payment_submissions TO anon;
GRANT SELECT ON public.manual_payment_submissions TO anon;
GRANT UPDATE ON public.manual_payment_submissions TO anon;
GRANT DELETE ON public.order_items TO anon;
GRANT INSERT ON public.order_items TO anon;
GRANT SELECT ON public.order_items TO anon;
GRANT UPDATE ON public.order_items TO anon;
GRANT DELETE ON public.orders TO anon;
GRANT INSERT ON public.orders TO anon;
GRANT SELECT ON public.orders TO anon;
GRANT UPDATE ON public.orders TO anon;
GRANT DELETE ON public.product_download_sources TO anon;
GRANT INSERT ON public.product_download_sources TO anon;
GRANT SELECT ON public.product_download_sources TO anon;
GRANT UPDATE ON public.product_download_sources TO anon;
GRANT DELETE ON public.products TO anon;
GRANT INSERT ON public.products TO anon;
GRANT SELECT ON public.products TO anon;
GRANT UPDATE ON public.products TO anon;
GRANT DELETE ON public.profiles TO anon;
GRANT INSERT ON public.profiles TO anon;
GRANT SELECT ON public.profiles TO anon;
GRANT UPDATE ON public.profiles TO anon;
GRANT DELETE ON public.public_software_releases TO anon;
GRANT INSERT ON public.public_software_releases TO anon;
GRANT SELECT ON public.public_software_releases TO anon;
GRANT UPDATE ON public.public_software_releases TO anon;
GRANT DELETE ON public.public_vendors TO anon;
GRANT INSERT ON public.public_vendors TO anon;
GRANT SELECT ON public.public_vendors TO anon;
GRANT UPDATE ON public.public_vendors TO anon;
GRANT DELETE ON public.site_settings TO anon;
GRANT INSERT ON public.site_settings TO anon;
GRANT SELECT ON public.site_settings TO anon;
GRANT UPDATE ON public.site_settings TO anon;
GRANT DELETE ON public.software_releases TO anon;
GRANT INSERT ON public.software_releases TO anon;
GRANT SELECT ON public.software_releases TO anon;
GRANT UPDATE ON public.software_releases TO anon;
GRANT DELETE ON public.storage_egress_logs TO anon;
GRANT INSERT ON public.storage_egress_logs TO anon;
GRANT SELECT ON public.storage_egress_logs TO anon;
GRANT UPDATE ON public.storage_egress_logs TO anon;
GRANT DELETE ON public.storage_quota_alerts TO anon;
GRANT INSERT ON public.storage_quota_alerts TO anon;
GRANT SELECT ON public.storage_quota_alerts TO anon;
GRANT UPDATE ON public.storage_quota_alerts TO anon;
GRANT DELETE ON public.vendors TO anon;
GRANT INSERT ON public.vendors TO anon;
GRANT SELECT ON public.vendors TO anon;
GRANT UPDATE ON public.vendors TO anon;
GRANT SELECT ON public.analytics_download_clicks TO authenticated;
GRANT SELECT ON public.analytics_page_views TO authenticated;
GRANT SELECT ON public.analytics_visitors TO authenticated;
GRANT DELETE ON public.categories TO authenticated;
GRANT INSERT ON public.categories TO authenticated;
GRANT SELECT ON public.categories TO authenticated;
GRANT UPDATE ON public.categories TO authenticated;
GRANT DELETE ON public.free_download_controls TO authenticated;
GRANT INSERT ON public.free_download_controls TO authenticated;
GRANT SELECT ON public.free_download_controls TO authenticated;
GRANT UPDATE ON public.free_download_controls TO authenticated;
GRANT DELETE ON public.license_activations TO authenticated;
GRANT INSERT ON public.license_activations TO authenticated;
GRANT SELECT ON public.license_activations TO authenticated;
GRANT UPDATE ON public.license_activations TO authenticated;
GRANT DELETE ON public.licenses TO authenticated;
GRANT INSERT ON public.licenses TO authenticated;
GRANT SELECT ON public.licenses TO authenticated;
GRANT UPDATE ON public.licenses TO authenticated;
GRANT DELETE ON public.manual_payment_submissions TO authenticated;
GRANT INSERT ON public.manual_payment_submissions TO authenticated;
GRANT SELECT ON public.manual_payment_submissions TO authenticated;
GRANT UPDATE ON public.manual_payment_submissions TO authenticated;
GRANT SELECT ON public.membership_payments TO authenticated;
GRANT DELETE ON public.order_items TO authenticated;
GRANT INSERT ON public.order_items TO authenticated;
GRANT SELECT ON public.order_items TO authenticated;
GRANT UPDATE ON public.order_items TO authenticated;
GRANT DELETE ON public.orders TO authenticated;
GRANT INSERT ON public.orders TO authenticated;
GRANT SELECT ON public.orders TO authenticated;
GRANT UPDATE ON public.orders TO authenticated;
GRANT DELETE ON public.product_download_sources TO authenticated;
GRANT INSERT ON public.product_download_sources TO authenticated;
GRANT SELECT ON public.product_download_sources TO authenticated;
GRANT UPDATE ON public.product_download_sources TO authenticated;
GRANT DELETE ON public.products TO authenticated;
GRANT INSERT ON public.products TO authenticated;
GRANT SELECT ON public.products TO authenticated;
GRANT UPDATE ON public.products TO authenticated;
GRANT DELETE ON public.profiles TO authenticated;
GRANT INSERT ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE ON public.profiles TO authenticated;
GRANT DELETE ON public.public_software_releases TO authenticated;
GRANT INSERT ON public.public_software_releases TO authenticated;
GRANT SELECT ON public.public_software_releases TO authenticated;
GRANT UPDATE ON public.public_software_releases TO authenticated;
GRANT DELETE ON public.public_vendors TO authenticated;
GRANT INSERT ON public.public_vendors TO authenticated;
GRANT SELECT ON public.public_vendors TO authenticated;
GRANT UPDATE ON public.public_vendors TO authenticated;
GRANT SELECT ON public.seller_withdrawals TO authenticated;
GRANT DELETE ON public.site_settings TO authenticated;
GRANT INSERT ON public.site_settings TO authenticated;
GRANT SELECT ON public.site_settings TO authenticated;
GRANT UPDATE ON public.site_settings TO authenticated;
GRANT DELETE ON public.software_releases TO authenticated;
GRANT INSERT ON public.software_releases TO authenticated;
GRANT SELECT ON public.software_releases TO authenticated;
GRANT UPDATE ON public.software_releases TO authenticated;
GRANT DELETE ON public.storage_egress_logs TO authenticated;
GRANT INSERT ON public.storage_egress_logs TO authenticated;
GRANT SELECT ON public.storage_egress_logs TO authenticated;
GRANT UPDATE ON public.storage_egress_logs TO authenticated;
GRANT DELETE ON public.storage_quota_alerts TO authenticated;
GRANT INSERT ON public.storage_quota_alerts TO authenticated;
GRANT SELECT ON public.storage_quota_alerts TO authenticated;
GRANT UPDATE ON public.storage_quota_alerts TO authenticated;
GRANT DELETE ON public.vendors TO authenticated;
GRANT INSERT ON public.vendors TO authenticated;
GRANT SELECT ON public.vendors TO authenticated;
GRANT UPDATE ON public.vendors TO authenticated;

-- ---- 9.1b VIEW WRITE HARDENING: revoke DML on the two public views (N14 / U-15) ----
-- CHANGE OF BEHAVIOUR, flagged deliberately, not copied blindly. 9.1 above is faithful to the
-- export, and the export is itself unsafe: 12-grants-tables.json (mirrored verbatim by
-- 28-grants-nonowner.sql L58-L81) gives anon AND authenticated INSERT/UPDATE/DELETE on both
-- public_* views. That grant set is not safe on its own, because a plain PostgreSQL view reads
-- and writes its base tables AS THE VIEW OWNER: the base table's RLS policies are evaluated
-- with the owner's privileges, and the package never issues FORCE ROW LEVEL SECURITY
-- (0 occurrences across 0001-0008 and across the whole supabase/audit/ export), so the
-- policies in 0008 do not constrain a write that arrives through a view.
--
--   public_vendors (0006 L35-L43) is a single-table projection -> auto-updatable -> a caller
--   holding only the public anon key could change or delete ANY ACTIVE vendor row
--   (store_name, slug, bio, cover_url), bypassing "Vendors update own store" (0008 L128) and
--   "Admins manage all vendors" (0008 L125), and could INSERT straight past the vendor
--   application gate "Users apply to be vendor" (0008 L126: user_id = auth.uid() AND
--   status = 'pending' AND commission_rate = 15.00).
--   public_software_releases (0006 L19-L32) joins software_releases to products, so it is NOT
--   auto-updatable today and its DML grants are inert. "Inert" is a property of the current
--   definition, not a guarantee: any future rewrite of the view would silently arm them.
--
-- SELECT is deliberately left granted on both views. Measured app usage of the two views:
-- public_vendors is read twice (apps/web/app/page.tsx L180, apps/web/app/products/[slug]/page.tsx
-- L66 - both .select() only) and public_software_releases has no app call site at all; its SELECT
-- grant is kept for export parity, not because a reader needs it. Verified that no call site
-- writes through a view: across apps/ there is no insert/update/delete/upsert targeting
-- public_vendors or public_software_releases. Direct DML on the BASE tables keeps its 9.1 grants
-- and stays RLS-bound, which is the behaviour the app depends on.
--
-- Placed AFTER 9.1 so the resulting ACL is deterministic regardless of statement order in this
-- file: 12 of the 141 privileges granted above (3 privileges x 2 views x 2 roles) are revoked
-- here, leaving 129 in force. The 4 surviving view privileges are the four
-- `GRANT SELECT ON public.public_*` statements in 9.1 above.
REVOKE INSERT, UPDATE, DELETE
ON public.public_vendors, public.public_software_releases
FROM anon, authenticated;

-- ---- 9.2 Sequence USAGE ----
-- Comment-only correction (Phase 3.4.2), closing the two documentation defects reported in
-- PHASE-3.4-PRE-EXECUTION-REPORT.md 4.5. No executable statement here changed.
--   * "never exported" described the Phase 1.5 artifacts only. Phase 3.4 read the live
--     pg_class.relacl / pg_default_acl rows for these sequences, so the SOURCE-side answer
--     exists. What remains unknown is the TARGET-side ACL, which can only be probed after
--     apply: U-5 stays RUNTIME VERIFY for anon/authenticated.
--   * nothing here was ever "verified at execution time" or "granted". No migration has been
--     run; the statements below stay commented out on purpose.
-- analytics_page_views and analytics_download_clicks default their id from these sequences, so a
-- missing USAGE makes INSERT fail for whichever role performs it. The role that inserts is
-- service_role (call-site census in PHASE-3.4.2-SERVICE-ROLE-AND-DEFAULT-ACL-REPORT.md), and 9.7
-- grants it USAGE there - USAGE only, because nextval() needs nothing more.
-- Candidates for the two app roles, still COMMENTED OUT so nothing is invented as applied; the
-- app never inserts into these tables as anon or as authenticated:
--   GRANT USAGE, SELECT ON SEQUENCE public.analytics_page_views_id_seq TO anon, authenticated;
--   GRANT USAGE, SELECT ON SEQUENCE public.analytics_download_clicks_id_seq TO anon, authenticated;

-- ---- 9.3 Function EXECUTE for anon / authenticated (15) ----
-- Source: 13-grants-functions.json (anon 3, authenticated 12).
GRANT EXECUTE ON FUNCTION public.activate_license_machine TO anon;
GRANT EXECUTE ON FUNCTION public.get_product_download_sources_public TO anon;
GRANT EXECUTE ON FUNCTION public.is_admin TO anon;
GRANT EXECUTE ON FUNCTION public.activate_license_machine TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_seller_withdrawal TO authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_report TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_membership_payment TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_product_download_sources_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_product_download_sources_public TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_vendor TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_storage_egress TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_membership_payment TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_seller_withdrawal TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_manual_payment TO authenticated;

-- ---- 9.4 SECURITY HARDENING: revoke default PUBLIC EXECUTE ----
-- CHANGE OF BEHAVIOUR, flagged deliberately, not copied blindly. 13-grants-functions.json
-- shows PUBLIC retains EXECUTE on 12 of the 21 app functions, including every trigger
-- guard and get_product_download_sources_admin. PostgREST exposes a function as an RPC
-- to any role that can execute it, so PUBLIC here means "callable by anon".
-- Precedent in the tracked repo: migrations/20261016091958_initial-schema.sql:28 already
-- does exactly this for is_admin(). The anon/authenticated grants in 9.3 are unaffected.
-- service_role is a different case: it held EXECUTE on these functions through PUBLIC only, so this
-- revoke takes it away as well. That is intended for every function except log_storage_egress,
-- which the app calls as service_role and which 9.8 therefore grants back explicitly.
--
-- COUNT NOTE (Phase 3.2, finding F-2): 11 revokes appear here, not 12. The 12th exposed
-- function is handle_new_user(), which is NOT created by the base sequence at all - it lives in
-- ../deferred/9001_deferred_auth_trigger.sql. Revoking on it here made file 0009 abort with
-- "function public.handle_new_user() does not exist" whenever 9001 stayed deferred, so the base
-- package silently depended on a file it declared out of scope. That REVOKE now follows its
-- function into the deferred step; the exposure remains closed, only the order changed.
-- COUNT NOTE 2 (Phase 3.4.1, widened in Phase 3.4.2): a whole-file `^REVOKE` census now returns 13,
-- not 11. The two extra statements are not about functions: one is the VIEW DML revoke in 9.1b, the
-- other is the non-DML table revoke in 9.9. The function-revoke count here is still 11; 11 + 1
-- deferred (9001) = 12 still holds for functions only. Do not "restore" a 12th function revoke here on
-- the strength of a file-level count, and do not read 13 as 13 exposed functions.
REVOKE ALL ON FUNCTION public.analytics_dhaka_day FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_order_item_guard FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_order_update_guard FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_profile_update_guard FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_single_primary_download FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_vendor_update_guard FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_product_download_sources_admin FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_product_download_sources_public FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_storage_egress FROM PUBLIC;
REVOKE ALL ON FUNCTION public.recalculate_order_total FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_order_item_data FROM PUBLIC;

-- ---- 9.5 Sequence values (06-sequences.json) ----
-- Live last_value is HIGHER than max(id) because rows were deleted; setting it to
-- max(id) would risk key reuse, so the exported values are applied verbatim.
SELECT setval('public.analytics_download_clicks_id_seq', 12, true);
SELECT setval('public.analytics_page_views_id_seq', 717, true);

-- ---- 9.6 SERVICE_ROLE TABLE PRIVILEGES (36) (N16 / U-17) ----
-- CHANGE OF BEHAVIOUR, flagged deliberately. Nothing in the export could have produced this
-- section: 12-grants-tables.json lists grantees anon / authenticated / project_admin only, because
-- service_role does not exist on the source platform. On the Supabase target it does exist, and it
-- is the identity assumed by the server-side factories in apps/web/lib/insforge-server.ts -
-- getAdminClient() and getServerClient() both send the server-only key as the API key, and
-- getAuthenticatedAdmin() / getAuthenticatedSeller() hand that same client back as adminDb. The
-- target's public-schema default ACL gives service_role no CRUD on newly created tables, so without
-- this section every privileged server path fails with 42501. BYPASSRLS is not an object privilege:
-- it only stops policies filtering a role that already holds the privilege.
--
-- The list is the measured call-site census over apps/web (104 files scanned), one privilege per
-- statement in the 9.1 style, no GRANT OPTION (service_role must not re-grant). Deliberately absent:
--   licenses, license_activations - reachable only from the dormant Deno handlers in functions/
--     (U-12), which are not part of the Next.js app; no apps/web service_role call site touches
--     them. Port those handlers and this section must be revisited.
--   seller_withdrawals - the only access is userClient (end-user JWT) in api/admin/withdrawals and
--     api/seller/withdrawals; 9.1 already covers authenticated.
--   the two public_* views - no service_role call site reads or writes either one.
--   DELETE, except on the two tables where the app really deletes: orders (api/checkout/manual) and
--     product_download_sources (admin download-source DELETE handler). Everywhere else service_role
--     needs SELECT/INSERT/UPDATE only, or just one of them.
--   SELECT on analytics_visitors, analytics_page_views, analytics_download_clicks - the app never
--     reads these as service_role; reporting goes through analytics_report as the end-user JWT.
GRANT INSERT ON public.analytics_download_clicks TO service_role;
GRANT INSERT ON public.analytics_page_views TO service_role;
GRANT INSERT ON public.analytics_visitors TO service_role;
GRANT SELECT ON public.categories TO service_role;
GRANT INSERT ON public.free_download_controls TO service_role;
GRANT SELECT ON public.free_download_controls TO service_role;
GRANT UPDATE ON public.free_download_controls TO service_role;
GRANT SELECT ON public.manual_payment_submissions TO service_role;
GRANT INSERT ON public.membership_payments TO service_role;
GRANT SELECT ON public.membership_payments TO service_role;
GRANT UPDATE ON public.membership_payments TO service_role;
GRANT SELECT ON public.order_items TO service_role;
GRANT DELETE ON public.orders TO service_role;
GRANT DELETE ON public.product_download_sources TO service_role;
GRANT INSERT ON public.product_download_sources TO service_role;
GRANT SELECT ON public.product_download_sources TO service_role;
GRANT UPDATE ON public.product_download_sources TO service_role;
GRANT INSERT ON public.products TO service_role;
GRANT SELECT ON public.products TO service_role;
GRANT UPDATE ON public.products TO service_role;
GRANT INSERT ON public.profiles TO service_role;
GRANT SELECT ON public.profiles TO service_role;
GRANT UPDATE ON public.profiles TO service_role;
GRANT INSERT ON public.site_settings TO service_role;
GRANT SELECT ON public.site_settings TO service_role;
GRANT UPDATE ON public.site_settings TO service_role;
GRANT INSERT ON public.software_releases TO service_role;
GRANT SELECT ON public.software_releases TO service_role;
GRANT UPDATE ON public.software_releases TO service_role;
GRANT SELECT ON public.storage_egress_logs TO service_role;
GRANT INSERT ON public.storage_quota_alerts TO service_role;
GRANT SELECT ON public.storage_quota_alerts TO service_role;
GRANT UPDATE ON public.storage_quota_alerts TO service_role;
GRANT INSERT ON public.vendors TO service_role;
GRANT SELECT ON public.vendors TO service_role;
GRANT UPDATE ON public.vendors TO service_role;

-- ---- 9.7 SERVICE_ROLE SEQUENCE USAGE (2) (N16 / U-17) ----
-- analytics_page_views.id and analytics_download_clicks.id default to nextval() (0003), and the
-- only INSERT paths into those two tables run as service_role: the analytics ingest route and the
-- download click logger. USAGE is sufficient for nextval(); SELECT (currval/lastval) and UPDATE
-- (setval) are used by no call site, and the setval statements in 9.5 run as the migration role,
-- which owns the sequences. analytics_visitors needs nothing here - its key is the text visitor_id
-- and it has no sequence.
-- This is also the measured answer to the open question 9.2 leaves commented out (U-5): anon and
-- authenticated hold no INSERT on either table in 9.1 and never insert into them in the app, so the
-- candidate grants in 9.2 stay commented instead of being guessed at.
-- Not a guess: PHASE-3.4-PRE-EXECUTION-REPORT.md 4.4 read the live sequence ACLs and named these
-- two exact statements as the minimal remedy for the writer role; Phase 3.4.2 applies them as text
-- instead of leaving them as a probe instruction.
GRANT USAGE ON SEQUENCE public.analytics_download_clicks_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.analytics_page_views_id_seq TO service_role;

-- ---- 9.8 SERVICE_ROLE FUNCTION EXECUTE (1) (N16 / U-17) ----
-- REQUIRED BY 9.4, not by the export. log_storage_egress is in the 9.4 revoke list: on the source
-- platform privileged callers reached it through the implicit PUBLIC grant, and 9.4 removes exactly
-- that grant. 9.3 restores EXECUTE for anon and authenticated but says nothing about service_role,
-- so after 9.4 the role that actually calls this function would no longer be able to. The caller is
-- apps/web/lib/download/resolve.ts, reached from the public download redirect - it fails 42501
-- without this statement.
-- The function is SECURITY DEFINER with a pinned search_path (0005), so it writes storage_egress_logs
-- as its owner; that is why 9.6 gives service_role SELECT only on that table.
-- This is the ONLY RPC the app calls as service_role. The other five RPC names - analytics_report,
-- admin_update_seller_withdrawal, approve_membership_payment, reject_membership_payment,
-- request_seller_withdrawal - all go through getUserClient(token), i.e. the end-user JWT, and are
-- covered by 9.3. Granting service_role EXECUTE on them would widen access with no caller.
-- is_admin is likewise left un-granted: its only service_role caller is an untracked local scratch
-- script with no git entry, and the role needs it nowhere - BYPASSRLS means no RLS policy
-- expression, and therefore no is_admin() call, is evaluated for service_role queries at all.
GRANT EXECUTE ON FUNCTION public.log_storage_egress TO service_role;

-- ---- 9.9 NON-DML PRIVILEGE HARDENING for anon / authenticated (160) (N15 / U-16) ----
-- CHANGE OF BEHAVIOUR, flagged deliberately. The platform's public-schema default ACL hands these
-- four privileges to anon and authenticated on every table the migration role creates, so they are
-- already on the 0003 tables before 9.1 says a word about them - and 9.1 cannot remove them, because
-- it only ever GRANTs. The future-object half of the same problem is fixed at the top of 0001,
-- before 0003 creates anything; this statement cleans up the 20 tables 0003 does create.
-- None of the four is reachable from the app: PostgREST issues SELECT/INSERT/UPDATE/DELETE only, so
-- TRUNCATE, REFERENCES, TRIGGER and MAINTAIN (PG17 VACUUM / ANALYZE / CLUSTER / REINDEX / LOCK) are
-- direct-SQL attack surface held by a role whose key is public. Removing them changes no RLS outcome
-- - they never granted row access - and leaves the intended 9.1 DML set untouched, because this
-- statement names only non-DML privileges.
-- The objects are listed by name instead of using ALL TABLES IN SCHEMA public on purpose: the schema
-- also holds the two public_* views from 0006, and the privilege set a view accepts is not a
-- table's. Naming the tables keeps this statement valid whatever 0006 does next.
-- MAINTAIN requires PostgreSQL 17+ (target verified 17.12); on 16 or below it must be dropped from
-- here and from 0001, or both statements fail with an unrecognized privilege type.
-- If the default ACL never contained these entries, PostgreSQL answers with a non-fatal
-- "privileges ... may not exist to revoke" WARNING, not an error. That WARNING is expected and is
-- not a failed hardening; confirm the end state with the probes in UNRESOLVED-ITEMS.md.
REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
ON public.analytics_download_clicks, public.analytics_page_views, public.analytics_visitors,
   public.categories, public.free_download_controls, public.license_activations, public.licenses,
   public.manual_payment_submissions, public.membership_payments, public.order_items, public.orders,
   public.product_download_sources, public.products, public.profiles, public.seller_withdrawals,
   public.site_settings, public.software_releases, public.storage_egress_logs,
   public.storage_quota_alerts, public.vendors
FROM anon, authenticated;
