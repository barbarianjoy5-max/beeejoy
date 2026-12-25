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

-- FILE 0008 - Row Level Security: enable on 20 tables + 45 of the 46 policies.
-- Source: 25-full-schema-export.sql (ENABLE RLS) and 11-policies.json (policy bodies,
--      reassembled from tableName/policyName/cmd/roles/qual/withCheck).
-- 1 policy is QUARANTINED into ../deferred/9002_unresolved_policies.sql: Service role insert egress logs.
-- No FORCE ROW LEVEL SECURITY is emitted: the live DB uses none (0 hits in 25).
-- IMPORTANT (U-1): 22 of these 45 policies evaluate auth.uid() (statement-level count, Phase 3.2;
--      the earlier "24" was a line-level grep that double-counted two multi-line policies).
--      InsForge's own auth.uid() implementation lives in the auth schema and was NEVER exported, so
--      equivalence with Supabase is UNPROVEN. Run ../deferred/9003_verify_auth_uid.sql over HTTP
--      with each key (never as the migration role) before trusting any of them. 31 of the 45 call
--      is_admin(), which itself calls auth.uid(); 4 policies use neither. Everything here is written
--      to fail CLOSED when auth.uid() returns NULL, so a broken uid denies rather than over-grants.
-- Role-elevation check: no policy in this file grants the ability to write profiles.role;
--      the only row-level protection on profiles UPDATE is "Users can update own non-role
--      fields", and 0005 enforce_profile_update_guard is what actually pins the role.

-- ---- 8.1 Enable RLS (20 tables) ----
ALTER TABLE public.analytics_download_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.free_download_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.license_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_payment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_download_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.software_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_egress_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_quota_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;

-- ---- 8.2 Policies ----
CREATE POLICY "Allow admin read on analytics_download_clicks" ON public.analytics_download_clicks FOR SELECT TO public USING (is_admin());
CREATE POLICY "Allow admin read on analytics_page_views" ON public.analytics_page_views FOR SELECT TO public USING (is_admin());
CREATE POLICY "Allow admin read on analytics_visitors" ON public.analytics_visitors FOR SELECT TO public USING (is_admin());
CREATE POLICY "Admins manage categories" ON public.categories FOR ALL TO public USING (is_admin());
CREATE POLICY "Public read categories" ON public.categories FOR SELECT TO public USING (true);
CREATE POLICY "Admins manage free download controls" ON public.free_download_controls FOR ALL TO public USING (is_admin());
CREATE POLICY "Public read free download pause status" ON public.free_download_controls FOR SELECT TO public USING (true);
CREATE POLICY "Admins manage activations" ON public.license_activations FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers view own activations" ON public.license_activations FOR SELECT TO public USING (((license_id IN ( SELECT licenses.id
   FROM licenses
  WHERE (licenses.customer_id = auth.uid()))) OR is_admin()));
CREATE POLICY "Admins manage licenses" ON public.licenses FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers view own active licenses" ON public.licenses FOR SELECT TO public USING (((customer_id = auth.uid()) OR is_admin()));
CREATE POLICY "Admins review payment submissions" ON public.manual_payment_submissions FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers submit payment proof" ON public.manual_payment_submissions FOR INSERT TO public WITH CHECK (((order_id IN ( SELECT orders.id
   FROM orders
  WHERE (orders.customer_id = auth.uid()))) AND (status = 'submitted'::text)));
CREATE POLICY "Customers view own payment submissions" ON public.manual_payment_submissions FOR SELECT TO public USING (((order_id IN ( SELECT orders.id
   FROM orders
  WHERE (orders.customer_id = auth.uid()))) OR is_admin()));
CREATE POLICY "membership_payments_admin_all" ON public.membership_payments FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "membership_payments_select_own" ON public.membership_payments FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR is_admin()));
CREATE POLICY "Admins manage order items" ON public.order_items FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers delete own pending order items" ON public.order_items FOR DELETE TO public USING ((order_id IN ( SELECT orders.id
   FROM orders
  WHERE ((orders.customer_id = auth.uid()) AND (orders.status = 'pending_payment'::text)))));
CREATE POLICY "Customers insert own order items" ON public.order_items FOR INSERT TO public WITH CHECK ((order_id IN ( SELECT orders.id
   FROM orders
  WHERE ((orders.customer_id = auth.uid()) AND (orders.status = 'pending_payment'::text)))));
CREATE POLICY "Customers view own order items" ON public.order_items FOR SELECT TO public USING (((order_id IN ( SELECT orders.id
   FROM orders
  WHERE (orders.customer_id = auth.uid()))) OR (vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE (vendors.user_id = auth.uid()))) OR is_admin()));
CREATE POLICY "Admins manage all orders" ON public.orders FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers insert pending orders" ON public.orders FOR INSERT TO public WITH CHECK (((customer_id = auth.uid()) AND (status = 'pending_payment'::text)));
CREATE POLICY "Customers update own pending orders" ON public.orders FOR UPDATE TO public USING (((customer_id = auth.uid()) AND (status = 'pending_payment'::text)));
CREATE POLICY "Customers view own orders" ON public.orders FOR SELECT TO public USING (((customer_id = auth.uid()) OR is_admin()));
CREATE POLICY "Admins manage download sources" ON public.product_download_sources FOR ALL TO public USING (is_admin());
CREATE POLICY "Public read active download sources" ON public.product_download_sources FOR SELECT TO public USING (((status = 'active'::download_source_status) AND (product_id IN ( SELECT products.id
   FROM products
  WHERE (products.status = 'published'::text)))));
CREATE POLICY "Vendors manage own download sources" ON public.product_download_sources FOR ALL TO public USING ((product_id IN ( SELECT products.id
   FROM products
  WHERE (products.vendor_id IN ( SELECT vendors.id
           FROM vendors
          WHERE ((vendors.user_id = auth.uid()) AND (vendors.status = 'active'::text)))))));
CREATE POLICY "Active vendors insert products" ON public.products FOR INSERT TO public WITH CHECK (((vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE ((vendors.user_id = auth.uid()) AND (vendors.status = 'active'::text)))) OR is_admin()));
CREATE POLICY "Admins delete products" ON public.products FOR DELETE TO public USING (is_admin());
CREATE POLICY "Public read published products" ON public.products FOR SELECT TO public USING (((status = 'published'::text) OR (vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE (vendors.user_id = auth.uid()))) OR is_admin()));
CREATE POLICY "Vendors update own products" ON public.products FOR UPDATE TO public USING (((vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE (vendors.user_id = auth.uid()))) OR is_admin()));
CREATE POLICY "Admins full access on profiles" ON public.profiles FOR ALL TO public USING (is_admin());
CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT TO public USING ((auth.uid() = id));
CREATE POLICY "Users can update own non-role fields" ON public.profiles FOR UPDATE TO public USING ((auth.uid() = id)) WITH CHECK ((auth.uid() = id));
CREATE POLICY "seller_withdrawals_select_admin" ON public.seller_withdrawals FOR SELECT TO authenticated USING (is_admin());
CREATE POLICY "seller_withdrawals_select_vendor" ON public.seller_withdrawals FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = seller_withdrawals.vendor_id) AND (v.user_id = auth.uid())))));
CREATE POLICY "Allow admin full access on site_settings" ON public.site_settings FOR ALL TO public USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Allow public read on homepage animation setting" ON public.site_settings FOR SELECT TO public USING ((key = 'homepage_hero_animation'::text));
CREATE POLICY "Vendors and admins manage releases" ON public.software_releases FOR ALL TO public USING (((product_id IN ( SELECT products.id
   FROM products
  WHERE (products.vendor_id IN ( SELECT vendors.id
           FROM vendors
          WHERE (vendors.user_id = auth.uid()))))) OR is_admin()));
CREATE POLICY "Admins read egress logs" ON public.storage_egress_logs FOR SELECT TO public USING (is_admin());
CREATE POLICY "Admins manage quota alerts" ON public.storage_quota_alerts FOR ALL TO public USING (is_admin());
CREATE POLICY "Admins manage all vendors" ON public.vendors FOR ALL TO public USING (is_admin());
CREATE POLICY "Users apply to be vendor" ON public.vendors FOR INSERT TO public WITH CHECK (((user_id = auth.uid()) AND (status = 'pending'::text) AND (commission_rate = 15.00)));
CREATE POLICY "Vendors and admins read base vendor record" ON public.vendors FOR SELECT TO public USING (((user_id = auth.uid()) OR is_admin()));
CREATE POLICY "Vendors update own store" ON public.vendors FOR UPDATE TO public USING (((user_id = auth.uid()) OR is_admin()));
