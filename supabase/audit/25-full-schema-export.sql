-- Database Export
-- Generated on: 2026-12-25T11:06:11.142Z
-- Format: SQL
-- Include Data: false
-- Row Limit: 1000 rows per table

-- Table: analytics_download_clicks
CREATE TABLE IF NOT EXISTS analytics_download_clicks (id bigint NOT NULL DEFAULT nextval('analytics_download_clicks_id_seq'::regclass), visitor_id text, click_id text NOT NULL, product_id uuid, product_slug text NOT NULL, provider text, download_source_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(), click_date date);

-- Indexes for table: analytics_download_clicks
CREATE INDEX idx_adc_product_by_date ON public.analytics_download_clicks USING btree (click_date, product_slug);
CREATE UNIQUE INDEX uq_adc_click_id ON public.analytics_download_clicks USING btree (click_id);

-- Foreign key constraints for table: analytics_download_clicks
ALTER TABLE analytics_download_clicks ADD CONSTRAINT analytics_download_clicks_download_source_id_fkey FOREIGN KEY (download_source_id) REFERENCES product_download_sources (id) ON DELETE SET NULL;
ALTER TABLE analytics_download_clicks ADD CONSTRAINT analytics_download_clicks_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL;

-- RLS enabled for table: analytics_download_clicks
ALTER TABLE analytics_download_clicks ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: analytics_download_clicks
CREATE POLICY "Allow admin read on analytics_download_clicks" ON analytics_download_clicks FOR SELECT TO public USING (is_admin());

-- Table: analytics_page_views
CREATE TABLE IF NOT EXISTS analytics_page_views (id bigint NOT NULL DEFAULT nextval('analytics_page_views_id_seq'::regclass), visitor_id text NOT NULL, page_path text NOT NULL, product_slug text, referrer_domain text, occurred_at timestamptz NOT NULL DEFAULT now(), view_date date);

-- Indexes for table: analytics_page_views
CREATE INDEX idx_analytics_pv_product_by_date ON public.analytics_page_views USING btree (view_date, product_slug) WHERE (product_slug IS NOT NULL);
CREATE INDEX idx_analytics_pv_view_date ON public.analytics_page_views USING btree (view_date);
CREATE UNIQUE INDEX uq_analytics_pv_visitor_path_day ON public.analytics_page_views USING btree (visitor_id, page_path, view_date);

-- RLS enabled for table: analytics_page_views
ALTER TABLE analytics_page_views ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: analytics_page_views
CREATE POLICY "Allow admin read on analytics_page_views" ON analytics_page_views FOR SELECT TO public USING (is_admin());

-- Table: analytics_visitors
CREATE TABLE IF NOT EXISTS analytics_visitors (visitor_id text NOT NULL, first_seen_at timestamptz NOT NULL DEFAULT now(), first_referrer_domain text);

-- Indexes for table: analytics_visitors
CREATE INDEX idx_analytics_visitors_first_seen ON public.analytics_visitors USING btree (first_seen_at);

-- RLS enabled for table: analytics_visitors
ALTER TABLE analytics_visitors ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: analytics_visitors
CREATE POLICY "Allow admin read on analytics_visitors" ON analytics_visitors FOR SELECT TO public USING (is_admin());

-- Table: categories
CREATE TABLE IF NOT EXISTS categories (id uuid NOT NULL DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL, description text, icon text, display_order integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: categories
CREATE UNIQUE INDEX categories_slug_key ON public.categories USING btree (slug);
CREATE INDEX idx_categories_slug ON public.categories USING btree (slug);

-- RLS enabled for table: categories
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: categories
CREATE POLICY "Admins manage categories" ON categories FOR ALL TO public USING (is_admin());
CREATE POLICY "Public read categories" ON categories FOR SELECT TO public USING (true);

-- Table: free_download_controls
CREATE TABLE IF NOT EXISTS free_download_controls (id uuid NOT NULL DEFAULT gen_random_uuid(), is_paused boolean NOT NULL DEFAULT false, paused_by uuid, paused_at timestamptz, pause_reason text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Foreign key constraints for table: free_download_controls
ALTER TABLE free_download_controls ADD CONSTRAINT free_download_controls_paused_by_fkey FOREIGN KEY (paused_by) REFERENCES auth.users (id) ON DELETE SET NULL;

-- RLS enabled for table: free_download_controls
ALTER TABLE free_download_controls ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: free_download_controls
CREATE POLICY "Admins manage free download controls" ON free_download_controls FOR ALL TO public USING (is_admin());
CREATE POLICY "Public read free download pause status" ON free_download_controls FOR SELECT TO public USING (true);

-- Table: license_activations
CREATE TABLE IF NOT EXISTS license_activations (id uuid NOT NULL DEFAULT gen_random_uuid(), license_id uuid NOT NULL, machine_fingerprint text NOT NULL, device_name text, os_info text, host_app_version text, last_ping_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: license_activations
CREATE INDEX idx_activations_license ON public.license_activations USING btree (license_id);
CREATE INDEX idx_activations_machine ON public.license_activations USING btree (machine_fingerprint);
CREATE UNIQUE INDEX uq_license_machine ON public.license_activations USING btree (license_id, machine_fingerprint);

-- Foreign key constraints for table: license_activations
ALTER TABLE license_activations ADD CONSTRAINT license_activations_license_id_fkey FOREIGN KEY (license_id) REFERENCES licenses (id) ON DELETE CASCADE;

-- RLS enabled for table: license_activations
ALTER TABLE license_activations ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: license_activations
CREATE POLICY "Admins manage activations" ON license_activations FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers view own activations" ON license_activations FOR SELECT TO public USING (((license_id IN ( SELECT licenses.id
   FROM licenses
  WHERE (licenses.customer_id = auth.uid()))) OR is_admin()));

-- Table: licenses
CREATE TABLE IF NOT EXISTS licenses (id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, customer_id uuid NOT NULL, product_id uuid NOT NULL, license_key_hash text NOT NULL, key_prefix text NOT NULL, status text NOT NULL DEFAULT 'active'::text, max_activations integer NOT NULL DEFAULT 2, current_activations integer NOT NULL DEFAULT 0, grace_period_days integer NOT NULL DEFAULT 7, expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: licenses
CREATE INDEX idx_licenses_customer ON public.licenses USING btree (customer_id);
CREATE INDEX idx_licenses_hash ON public.licenses USING btree (license_key_hash);
CREATE INDEX idx_licenses_product ON public.licenses USING btree (product_id);
CREATE INDEX idx_licenses_status ON public.licenses USING btree (status);
CREATE UNIQUE INDEX licenses_license_key_hash_key ON public.licenses USING btree (license_key_hash);
CREATE UNIQUE INDEX uq_order_product_license ON public.licenses USING btree (order_id, product_id);

-- Foreign key constraints for table: licenses
ALTER TABLE licenses ADD CONSTRAINT licenses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES auth.users (id) ON DELETE RESTRICT;
ALTER TABLE licenses ADD CONSTRAINT licenses_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT;
ALTER TABLE licenses ADD CONSTRAINT licenses_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT;

-- RLS enabled for table: licenses
ALTER TABLE licenses ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: licenses
CREATE POLICY "Admins manage licenses" ON licenses FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers view own active licenses" ON licenses FOR SELECT TO public USING (((customer_id = auth.uid()) OR is_admin()));

-- Table: manual_payment_submissions
CREATE TABLE IF NOT EXISTS manual_payment_submissions (id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, payment_channel text NOT NULL, sender_identifier text NOT NULL, transaction_ref text NOT NULL, receipt_storage_path text, status text NOT NULL DEFAULT 'submitted'::text, reviewed_by uuid, reviewed_at timestamptz, admin_notes text, created_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: manual_payment_submissions
CREATE INDEX idx_payment_submissions_order ON public.manual_payment_submissions USING btree (order_id);
CREATE INDEX idx_payment_submissions_status ON public.manual_payment_submissions USING btree (status);
CREATE UNIQUE INDEX uq_active_payment_channel_trx ON public.manual_payment_submissions USING btree (payment_channel, upper(TRIM(BOTH FROM transaction_ref))) WHERE (status = ANY (ARRAY['submitted'::text, 'verified'::text]));

-- Foreign key constraints for table: manual_payment_submissions
ALTER TABLE manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE;
ALTER TABLE manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users (id) ON DELETE SET NULL;

-- RLS enabled for table: manual_payment_submissions
ALTER TABLE manual_payment_submissions ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: manual_payment_submissions
CREATE POLICY "Admins review payment submissions" ON manual_payment_submissions FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers submit payment proof" ON manual_payment_submissions FOR INSERT TO public WITH CHECK (((order_id IN ( SELECT orders.id
   FROM orders
  WHERE (orders.customer_id = auth.uid()))) AND (status = 'submitted'::text)));
CREATE POLICY "Customers view own payment submissions" ON manual_payment_submissions FOR SELECT TO public USING (((order_id IN ( SELECT orders.id
   FROM orders
  WHERE (orders.customer_id = auth.uid()))) OR is_admin()));

-- Table: membership_payments
CREATE TABLE IF NOT EXISTS membership_payments (id uuid NOT NULL DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL, user_id uuid NOT NULL, plan text NOT NULL, amount_bdt numeric NOT NULL, currency text NOT NULL DEFAULT 'BDT'::text, reference text NOT NULL, invoice_id text, gateway_txn_id text, status text NOT NULL DEFAULT 'pending'::text, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz, reviewed_by uuid, reviewed_at timestamptz, admin_notes text, checkout_url text, checkout_claimed_at timestamptz, checkout_url_at timestamptz, duration_value integer, duration_unit text, activated_at timestamptz, expires_at timestamptz);

-- Indexes for table: membership_payments
CREATE INDEX idx_membership_payments_status ON public.membership_payments USING btree (status);
CREATE INDEX idx_membership_payments_user ON public.membership_payments USING btree (user_id);
CREATE INDEX idx_membership_payments_vendor ON public.membership_payments USING btree (vendor_id);
CREATE UNIQUE INDEX membership_payments_reference_key ON public.membership_payments USING btree (reference);
CREATE UNIQUE INDEX uq_membership_payments_active_vendor_plan ON public.membership_payments USING btree (vendor_id, plan) WHERE (status = ANY (ARRAY['pending'::text, 'paid_pending_review'::text]));
CREATE UNIQUE INDEX uq_membership_payments_gateway_txn ON public.membership_payments USING btree (gateway_txn_id) WHERE (gateway_txn_id IS NOT NULL);

-- Foreign key constraints for table: membership_payments
ALTER TABLE membership_payments ADD CONSTRAINT membership_payments_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users (id);
ALTER TABLE membership_payments ADD CONSTRAINT membership_payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users (id) ON DELETE RESTRICT;
ALTER TABLE membership_payments ADD CONSTRAINT membership_payments_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE RESTRICT;

-- RLS enabled for table: membership_payments
ALTER TABLE membership_payments ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: membership_payments
CREATE POLICY membership_payments_admin_all ON membership_payments FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY membership_payments_select_own ON membership_payments FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR is_admin()));

-- Table: order_items
CREATE TABLE IF NOT EXISTS order_items (id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, product_id uuid NOT NULL, release_id uuid, vendor_id uuid NOT NULL, unit_price_cents integer NOT NULL, vendor_payout_cents integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: order_items
CREATE INDEX idx_order_items_order ON public.order_items USING btree (order_id);
CREATE INDEX idx_order_items_product ON public.order_items USING btree (product_id);
CREATE INDEX idx_order_items_vendor ON public.order_items USING btree (vendor_id);

-- Foreign key constraints for table: order_items
ALTER TABLE order_items ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE;
ALTER TABLE order_items ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT;
ALTER TABLE order_items ADD CONSTRAINT order_items_release_id_fkey FOREIGN KEY (release_id) REFERENCES software_releases (id) ON DELETE SET NULL;
ALTER TABLE order_items ADD CONSTRAINT order_items_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE RESTRICT;

-- RLS enabled for table: order_items
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: order_items
CREATE POLICY "Admins manage order items" ON order_items FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers delete own pending order items" ON order_items FOR DELETE TO public USING ((order_id IN ( SELECT orders.id
   FROM orders
  WHERE ((orders.customer_id = auth.uid()) AND (orders.status = 'pending_payment'::text)))));
CREATE POLICY "Customers insert own order items" ON order_items FOR INSERT TO public WITH CHECK ((order_id IN ( SELECT orders.id
   FROM orders
  WHERE ((orders.customer_id = auth.uid()) AND (orders.status = 'pending_payment'::text)))));
CREATE POLICY "Customers view own order items" ON order_items FOR SELECT TO public USING (((order_id IN ( SELECT orders.id
   FROM orders
  WHERE (orders.customer_id = auth.uid()))) OR (vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE (vendors.user_id = auth.uid()))) OR is_admin()));

-- Triggers for table: order_items
CREATE TRIGGER trg_order_item_guard BEFORE UPDATE ON order_items FOR EACH ROW EXECUTE FUNCTION enforce_order_item_guard();
CREATE TRIGGER trg_recalculate_order_total AFTER INSERT ON order_items FOR EACH ROW EXECUTE FUNCTION recalculate_order_total();
CREATE TRIGGER trg_recalculate_order_total AFTER DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION recalculate_order_total();
CREATE TRIGGER trg_recalculate_order_total AFTER UPDATE ON order_items FOR EACH ROW EXECUTE FUNCTION recalculate_order_total();
CREATE TRIGGER trg_validate_order_item BEFORE INSERT ON order_items FOR EACH ROW EXECUTE FUNCTION validate_order_item_data();

-- Table: orders
CREATE TABLE IF NOT EXISTS orders (id uuid NOT NULL DEFAULT gen_random_uuid(), order_number text NOT NULL, customer_id uuid NOT NULL, total_amount_cents integer NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'BDT'::text, payment_method text NOT NULL, status text NOT NULL DEFAULT 'pending_payment'::text, notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: orders
CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_id);
CREATE INDEX idx_orders_number ON public.orders USING btree (order_number);
CREATE INDEX idx_orders_status ON public.orders USING btree (status);
CREATE UNIQUE INDEX orders_order_number_key ON public.orders USING btree (order_number);

-- Foreign key constraints for table: orders
ALTER TABLE orders ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES auth.users (id) ON DELETE RESTRICT;

-- RLS enabled for table: orders
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: orders
CREATE POLICY "Admins manage all orders" ON orders FOR ALL TO public USING (is_admin());
CREATE POLICY "Customers insert pending orders" ON orders FOR INSERT TO public WITH CHECK (((customer_id = auth.uid()) AND (status = 'pending_payment'::text)));
CREATE POLICY "Customers update own pending orders" ON orders FOR UPDATE TO public USING (((customer_id = auth.uid()) AND (status = 'pending_payment'::text)));
CREATE POLICY "Customers view own orders" ON orders FOR SELECT TO public USING (((customer_id = auth.uid()) OR is_admin()));

-- Triggers for table: orders
CREATE TRIGGER trg_order_update_guard BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION enforce_order_update_guard();

-- Table: product_download_sources
CREATE TABLE IF NOT EXISTS product_download_sources (id uuid NOT NULL DEFAULT gen_random_uuid(), product_id uuid NOT NULL, provider USER-DEFINED NOT NULL, display_name text NOT NULL, priority integer NOT NULL DEFAULT 100, is_primary boolean NOT NULL DEFAULT false, status USER-DEFINED NOT NULL DEFAULT 'active'::download_source_status, config jsonb NOT NULL DEFAULT '{}'::jsonb, direct_download_url text, file_name text, file_size_bytes bigint, checksum_sha256 text, last_verified_at timestamptz, error_message text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: product_download_sources
CREATE INDEX idx_download_sources_priority ON public.product_download_sources USING btree (product_id, priority);
CREATE INDEX idx_download_sources_product ON public.product_download_sources USING btree (product_id);
CREATE INDEX idx_download_sources_provider ON public.product_download_sources USING btree (provider);
CREATE INDEX idx_download_sources_status ON public.product_download_sources USING btree (status);
CREATE UNIQUE INDEX uq_product_primary_download ON public.product_download_sources USING btree (product_id) WHERE (is_primary = true);

-- Foreign key constraints for table: product_download_sources
ALTER TABLE product_download_sources ADD CONSTRAINT product_download_sources_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE;

-- RLS enabled for table: product_download_sources
ALTER TABLE product_download_sources ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: product_download_sources
CREATE POLICY "Admins manage download sources" ON product_download_sources FOR ALL TO public USING (is_admin());
CREATE POLICY "Public read active download sources" ON product_download_sources FOR SELECT TO public USING (((status = 'active'::download_source_status) AND (product_id IN ( SELECT products.id
   FROM products
  WHERE (products.status = 'published'::text)))));
CREATE POLICY "Vendors manage own download sources" ON product_download_sources FOR ALL TO public USING ((product_id IN ( SELECT products.id
   FROM products
  WHERE (products.vendor_id IN ( SELECT vendors.id
           FROM vendors
          WHERE ((vendors.user_id = auth.uid()) AND (vendors.status = 'active'::text)))))));

-- Triggers for table: product_download_sources
CREATE TRIGGER trg_enforce_single_primary_download BEFORE INSERT ON product_download_sources FOR EACH ROW EXECUTE FUNCTION enforce_single_primary_download();
CREATE TRIGGER trg_enforce_single_primary_download BEFORE UPDATE ON product_download_sources FOR EACH ROW EXECUTE FUNCTION enforce_single_primary_download();

-- Table: products
CREATE TABLE IF NOT EXISTS products (id uuid NOT NULL DEFAULT gen_random_uuid(), vendor_id uuid, category_id uuid, title text NOT NULL, slug text NOT NULL, tagline text, description text, product_type text NOT NULL DEFAULT 'cep_extension'::text, price_cents integer NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'BDT'::text, status text NOT NULL DEFAULT 'draft'::text, thumbnail_url text, screenshots jsonb NOT NULL DEFAULT '[]'::jsonb, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, is_featured boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: products
CREATE INDEX idx_products_category ON public.products USING btree (category_id);
CREATE INDEX idx_products_slug ON public.products USING btree (slug);
CREATE INDEX idx_products_status ON public.products USING btree (status);
CREATE INDEX idx_products_vendor ON public.products USING btree (vendor_id);
CREATE UNIQUE INDEX products_slug_key ON public.products USING btree (slug);

-- Foreign key constraints for table: products
ALTER TABLE products ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL;
ALTER TABLE products ADD CONSTRAINT products_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE CASCADE;

-- RLS enabled for table: products
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: products
CREATE POLICY "Active vendors insert products" ON products FOR INSERT TO public WITH CHECK (((vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE ((vendors.user_id = auth.uid()) AND (vendors.status = 'active'::text)))) OR is_admin()));
CREATE POLICY "Admins delete products" ON products FOR DELETE TO public USING (is_admin());
CREATE POLICY "Public read published products" ON products FOR SELECT TO public USING (((status = 'published'::text) OR (vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE (vendors.user_id = auth.uid()))) OR is_admin()));
CREATE POLICY "Vendors update own products" ON products FOR UPDATE TO public USING (((vendor_id IN ( SELECT vendors.id
   FROM vendors
  WHERE (vendors.user_id = auth.uid()))) OR is_admin()));

-- Table: profiles
CREATE TABLE IF NOT EXISTS profiles (id uuid NOT NULL, email text NOT NULL, full_name text, avatar_url text, phone text, role text NOT NULL DEFAULT 'customer'::text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: profiles
CREATE INDEX idx_profiles_role ON public.profiles USING btree (role);

-- Foreign key constraints for table: profiles
ALTER TABLE profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users (id) ON DELETE CASCADE;

-- RLS enabled for table: profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: profiles
CREATE POLICY "Admins full access on profiles" ON profiles FOR ALL TO public USING (is_admin());
CREATE POLICY "Users can read own profile" ON profiles FOR SELECT TO public USING ((auth.uid() = id));
CREATE POLICY "Users can update own non-role fields" ON profiles FOR UPDATE TO public USING ((auth.uid() = id)) WITH CHECK ((auth.uid() = id));

-- Triggers for table: profiles
CREATE TRIGGER trg_profile_update_guard BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION enforce_profile_update_guard();

-- Table: seller_withdrawals
CREATE TABLE IF NOT EXISTS seller_withdrawals (id uuid NOT NULL DEFAULT gen_random_uuid(), vendor_id uuid NOT NULL, amount_bdt numeric NOT NULL, payment_method text NOT NULL, account_number text NOT NULL, account_details jsonb NOT NULL DEFAULT '{}'::jsonb, status text NOT NULL DEFAULT 'pending'::text, rejection_reason text, processed_at timestamptz, processed_by uuid, transaction_reference text, notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: seller_withdrawals
CREATE INDEX idx_seller_withdrawals_status_created ON public.seller_withdrawals USING btree (status, created_at DESC);
CREATE INDEX idx_seller_withdrawals_vendor_status ON public.seller_withdrawals USING btree (vendor_id, status);

-- Foreign key constraints for table: seller_withdrawals
ALTER TABLE seller_withdrawals ADD CONSTRAINT seller_withdrawals_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES auth.users (id) ON DELETE SET NULL;
ALTER TABLE seller_withdrawals ADD CONSTRAINT seller_withdrawals_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors (id) ON DELETE RESTRICT;

-- RLS enabled for table: seller_withdrawals
ALTER TABLE seller_withdrawals ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: seller_withdrawals
CREATE POLICY seller_withdrawals_select_admin ON seller_withdrawals FOR SELECT TO authenticated USING (is_admin());
CREATE POLICY seller_withdrawals_select_vendor ON seller_withdrawals FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM vendors v
  WHERE ((v.id = seller_withdrawals.vendor_id) AND (v.user_id = auth.uid())))));

-- Table: site_settings
CREATE TABLE IF NOT EXISTS site_settings (key text NOT NULL, value jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now());

-- RLS enabled for table: site_settings
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: site_settings
CREATE POLICY "Allow admin full access on site_settings" ON site_settings FOR ALL TO public USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Allow public read on homepage animation setting" ON site_settings FOR SELECT TO public USING ((key = 'homepage_hero_animation'::text));

-- Table: software_releases
CREATE TABLE IF NOT EXISTS software_releases (id uuid NOT NULL DEFAULT gen_random_uuid(), product_id uuid NOT NULL, version_str text NOT NULL, changelog text, storage_path text NOT NULL, file_checksum_sha256 text, file_size_bytes bigint, min_host_version text, max_host_version text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: software_releases
CREATE INDEX idx_software_releases_active ON public.software_releases USING btree (is_active);
CREATE INDEX idx_software_releases_product ON public.software_releases USING btree (product_id);
CREATE UNIQUE INDEX uq_product_release_version ON public.software_releases USING btree (product_id, version_str);

-- Foreign key constraints for table: software_releases
ALTER TABLE software_releases ADD CONSTRAINT software_releases_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE;

-- RLS enabled for table: software_releases
ALTER TABLE software_releases ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: software_releases
CREATE POLICY "Vendors and admins manage releases" ON software_releases FOR ALL TO public USING (((product_id IN ( SELECT products.id
   FROM products
  WHERE (products.vendor_id IN ( SELECT vendors.id
           FROM vendors
          WHERE (vendors.user_id = auth.uid()))))) OR is_admin()));

-- Table: storage_egress_logs
CREATE TABLE IF NOT EXISTS storage_egress_logs (id uuid NOT NULL DEFAULT gen_random_uuid(), bucket_name text NOT NULL, object_path text NOT NULL, bytes_transferred bigint NOT NULL, product_id uuid, download_source_id uuid, downloaded_by uuid, downloaded_at timestamptz NOT NULL DEFAULT now(), user_agent text, referrer text);

-- Indexes for table: storage_egress_logs
CREATE INDEX idx_egress_logs_bucket ON public.storage_egress_logs USING btree (bucket_name);
CREATE INDEX idx_egress_logs_downloaded_at ON public.storage_egress_logs USING btree (downloaded_at);
CREATE INDEX idx_egress_logs_product ON public.storage_egress_logs USING btree (product_id);
CREATE INDEX idx_egress_logs_source ON public.storage_egress_logs USING btree (download_source_id);

-- Foreign key constraints for table: storage_egress_logs
ALTER TABLE storage_egress_logs ADD CONSTRAINT storage_egress_logs_download_source_id_fkey FOREIGN KEY (download_source_id) REFERENCES product_download_sources (id) ON DELETE SET NULL;
ALTER TABLE storage_egress_logs ADD CONSTRAINT storage_egress_logs_downloaded_by_fkey FOREIGN KEY (downloaded_by) REFERENCES auth.users (id) ON DELETE SET NULL;
ALTER TABLE storage_egress_logs ADD CONSTRAINT storage_egress_logs_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL;

-- RLS enabled for table: storage_egress_logs
ALTER TABLE storage_egress_logs ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: storage_egress_logs
CREATE POLICY "Admins read egress logs" ON storage_egress_logs FOR SELECT TO public USING (is_admin());
CREATE POLICY "Service role insert egress logs" ON storage_egress_logs FOR INSERT TO public WITH CHECK (true);

-- Table: storage_quota_alerts
CREATE TABLE IF NOT EXISTS storage_quota_alerts (id uuid NOT NULL DEFAULT gen_random_uuid(), bucket_name text NOT NULL, quota_bytes bigint NOT NULL, used_bytes bigint NOT NULL, threshold_percent numeric NOT NULL DEFAULT 70.00, alert_triggered boolean NOT NULL DEFAULT false, alert_sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Indexes for table: storage_quota_alerts
CREATE UNIQUE INDEX uq_bucket_alert ON public.storage_quota_alerts USING btree (bucket_name);

-- RLS enabled for table: storage_quota_alerts
ALTER TABLE storage_quota_alerts ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: storage_quota_alerts
CREATE POLICY "Admins manage quota alerts" ON storage_quota_alerts FOR ALL TO public USING (is_admin());

-- Table: vendors
CREATE TABLE IF NOT EXISTS vendors (id uuid NOT NULL DEFAULT gen_random_uuid(), user_id uuid NOT NULL, store_name text NOT NULL, slug text NOT NULL, bio text, status text NOT NULL DEFAULT 'pending'::text, commission_rate numeric NOT NULL DEFAULT 15.00, payout_info jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), cover_url text, membership_plan text NOT NULL DEFAULT 'basic'::text, product_limit integer NOT NULL DEFAULT 999, whatsapp_enabled boolean NOT NULL DEFAULT true, profile_picture_enabled boolean NOT NULL DEFAULT true, cover_photo_enabled boolean NOT NULL DEFAULT true, product_priority integer NOT NULL DEFAULT 0, showcase_enabled boolean NOT NULL DEFAULT false, downloadable_enabled boolean NOT NULL DEFAULT true, membership_activated_at timestamptz, membership_expires_at timestamptz, free_basic_status text NOT NULL DEFAULT 'inherit'::text);

-- Indexes for table: vendors
CREATE INDEX idx_vendors_membership_expiry ON public.vendors USING btree (membership_plan, membership_expires_at) WHERE (membership_expires_at IS NOT NULL);
CREATE INDEX idx_vendors_slug ON public.vendors USING btree (slug);
CREATE INDEX idx_vendors_status ON public.vendors USING btree (status);
CREATE INDEX idx_vendors_user_id ON public.vendors USING btree (user_id);
CREATE UNIQUE INDEX vendors_slug_key ON public.vendors USING btree (slug);
CREATE UNIQUE INDEX vendors_user_id_key ON public.vendors USING btree (user_id);

-- Foreign key constraints for table: vendors
ALTER TABLE vendors ADD CONSTRAINT vendors_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users (id) ON DELETE RESTRICT;

-- RLS enabled for table: vendors
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: vendors
CREATE POLICY "Admins manage all vendors" ON vendors FOR ALL TO public USING (is_admin());
CREATE POLICY "Users apply to be vendor" ON vendors FOR INSERT TO public WITH CHECK (((user_id = auth.uid()) AND (status = 'pending'::text) AND (commission_rate = 15.00)));
CREATE POLICY "Vendors and admins read base vendor record" ON vendors FOR SELECT TO public USING (((user_id = auth.uid()) OR is_admin()));
CREATE POLICY "Vendors update own store" ON vendors FOR UPDATE TO public USING (((user_id = auth.uid()) OR is_admin()));

-- Triggers for table: vendors
CREATE TRIGGER trg_vendor_update_guard BEFORE UPDATE ON vendors FOR EACH ROW EXECUTE FUNCTION enforce_vendor_update_guard();

-- Functions and Procedures
-- Function: activate_license_machine
CREATE OR REPLACE FUNCTION public.activate_license_machine(p_license_key_hash text, p_product_slug text, p_machine_fingerprint text, p_device_name text DEFAULT 'Unknown device'::text, p_os_info text DEFAULT 'Unknown OS'::text, p_host_app_version text DEFAULT 'Illustrator'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_license RECORD;
  v_activation_id UUID;
  v_grace_hours INT;
  v_grace_until TIMESTAMPTZ;
BEGIN
  -- 1. Exclusively lock the target license row to eliminate activation race conditions
  SELECT 
    l.id,
    l.status,
    l.max_activations,
    l.current_activations,
    l.grace_period_days,
    l.expires_at,
    p.slug AS product_slug
  INTO v_license
  FROM public.licenses l
  INNER JOIN public.products p ON p.id = l.product_id
  WHERE l.license_key_hash = p_license_key_hash
    AND p.slug = p_product_slug
  FOR UPDATE OF l;

  IF v_license.id IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Invalid license key or product mismatch');
  END IF;

  IF v_license.status != 'active' THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'License status is ' || v_license.status);
  END IF;

  IF v_license.expires_at IS NOT NULL AND v_license.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'License has expired');
  END IF;

  -- 2. Check if this machine is already registered
  SELECT id INTO v_activation_id
  FROM public.license_activations
  WHERE license_id = v_license.id AND machine_fingerprint = p_machine_fingerprint;

  IF v_activation_id IS NOT NULL THEN
    -- Existing activation: update heartbeat ping
    UPDATE public.license_activations
    SET last_ping_at = now()
    WHERE id = v_activation_id;
  ELSE
    -- New activation: enforce serialized quota check
    IF v_license.current_activations >= v_license.max_activations THEN
      RETURN jsonb_build_object(
        'valid', false, 
        'reason', format('Activation quota exceeded (%s/%s machines in use)', v_license.current_activations, v_license.max_activations)
      );
    END IF;

    -- Register activation
    INSERT INTO public.license_activations (
      license_id,
      machine_fingerprint,
      device_name,
      os_info,
      host_app_version,
      last_ping_at
    ) VALUES (
      v_license.id,
      p_machine_fingerprint,
      p_device_name,
      p_os_info,
      p_host_app_version,
      now()
    );

    -- Increment count
    UPDATE public.licenses
    SET current_activations = current_activations + 1,
        updated_at = now()
    WHERE id = v_license.id;

    v_license.current_activations := v_license.current_activations + 1;
  END IF;

  v_grace_hours := COALESCE(v_license.grace_period_days, 7) * 24;
  v_grace_until := now() + (v_grace_hours || ' hours')::INTERVAL;

  RETURN jsonb_build_object(
    'valid', true,
    'product', v_license.product_slug,
    'status', 'active',
    'current_activations', v_license.current_activations,
    'max_activations', v_license.max_activations,
    'offline_grace_until', v_grace_until,
    'server_time', now()
  );
END;
$function$
;

-- Function: admin_update_seller_withdrawal
CREATE OR REPLACE FUNCTION public.admin_update_seller_withdrawal(p_withdrawal_id uuid, p_new_status text, p_rejection_reason text DEFAULT NULL::text, p_transaction_reference text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
 RETURNS seller_withdrawals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
    v_admin_uid UUID;
    v_target_vendor_id UUID;
    v_withdrawal public.seller_withdrawals;
    v_clean_target_status TEXT;
    v_clean_reference TEXT;
    v_clean_rejection TEXT;
    v_clean_notes TEXT;
    v_updated_record public.seller_withdrawals;
BEGIN
    v_admin_uid := auth.uid();
    IF v_admin_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Caller is not an administrator.';
    END IF;

    IF p_withdrawal_id IS NULL THEN
        RAISE EXCEPTION 'Withdrawal ID cannot be null.';
    END IF;

    -- Explicit NULL guard before string transformations
    IF p_new_status IS NULL THEN
        RAISE EXCEPTION 'Target status cannot be null.';
    END IF;

    v_clean_target_status := lower(trim(p_new_status));
    IF v_clean_target_status NOT IN ('approved', 'paid', 'rejected') THEN
        RAISE EXCEPTION 'Invalid target status: %. Target status must be approved, paid, or rejected.', p_new_status;
    END IF;

    v_clean_reference := trim(p_transaction_reference);
    v_clean_rejection := trim(p_rejection_reason);
    v_clean_notes := trim(p_notes);

    -- Step 1: Preliminary read to determine target vendor
    SELECT vendor_id INTO v_target_vendor_id
    FROM public.seller_withdrawals
    WHERE id = p_withdrawal_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Withdrawal record not found.';
    END IF;

    -- Step 2: Strict vendor-first row locking (Level 1 Lock)
    PERFORM 1 FROM public.vendors WHERE id = v_target_vendor_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vendor profile associated with withdrawal not found.';
    END IF;

    -- Step 3: Lock withdrawal row (Level 2 Lock)
    SELECT * INTO v_withdrawal
    FROM public.seller_withdrawals
    WHERE id = p_withdrawal_id
    FOR UPDATE;

    -- Step 4: Post-wait revalidation
    IF v_withdrawal.vendor_id IS DISTINCT FROM v_target_vendor_id THEN
        RAISE EXCEPTION 'Concurrency conflict: Vendor association changed during processing.';
    END IF;

    -- Terminal state check
    IF v_withdrawal.status IN ('paid', 'rejected') THEN
        RAISE EXCEPTION 'Invalid state transition: Record is in terminal state % and cannot be modified.', v_withdrawal.status;
    END IF;

    -- State machine validation
    IF v_withdrawal.status = 'pending' AND v_clean_target_status NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid state transition: Pending request can only transition to approved or rejected.';
    END IF;

    IF v_withdrawal.status = 'approved' AND v_clean_target_status NOT IN ('paid', 'rejected') THEN
        RAISE EXCEPTION 'Invalid state transition: Approved request can only transition to paid or rejected.';
    END IF;

    IF v_clean_target_status = 'rejected' AND (v_clean_rejection IS NULL OR length(v_clean_rejection) = 0) THEN
        RAISE EXCEPTION 'Rejection reason is mandatory when rejecting a withdrawal.';
    END IF;

    IF v_clean_target_status = 'paid' AND (v_clean_reference IS NULL OR length(v_clean_reference) = 0) THEN
        RAISE EXCEPTION 'Transaction reference is mandatory when marking a withdrawal as paid.';
    END IF;

    -- Step 5: Update record with strict reference immutability on non-paid transitions
    UPDATE public.seller_withdrawals
    SET status = v_clean_target_status,
        rejection_reason = CASE 
            WHEN v_clean_target_status = 'rejected' THEN v_clean_rejection 
            ELSE rejection_reason 
        END,
        transaction_reference = CASE 
            WHEN v_clean_target_status = 'paid' THEN v_clean_reference 
            ELSE transaction_reference 
        END,
        notes = COALESCE(v_clean_notes, notes),
        processed_at = now(),
        processed_by = v_admin_uid,
        updated_at = now()
    WHERE id = p_withdrawal_id
    RETURNING * INTO v_updated_record;

    RETURN v_updated_record;
END;
$function$
;

-- Function: analytics_dhaka_day
CREATE OR REPLACE FUNCTION public.analytics_dhaka_day(p_instant timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT DATE '1970-01-01' + FLOOR((EXTRACT(EPOCH FROM p_instant) + 21600) / 86400)::int;
$function$
;

-- Function: analytics_report
CREATE OR REPLACE FUNCTION public.analytics_report(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_today date := public.analytics_dhaka_day(now());
  v_visits_today int := 0;
  v_unique_today int := 0;
  v_visits_range int := 0;
  v_unique_range int := 0;
  v_new int := 0;
  v_returning int := 0;
  v_overlap int := 0;
  v_downloads_today int := 0;
  v_downloads_range int := 0;
  v_download_visitors_today int := 0;
  v_download_visitors_range int := 0;
BEGIN
  -- Defence in depth: the RLS policies above already hide everything, but a
  -- non-admin must get an explicit refusal rather than an empty report.
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to OR (p_to - p_from) > 366 THEN
    RAISE EXCEPTION 'Invalid analytics date range' USING ERRCODE = '22023';
  END IF;

  -- Today (Asia/Dhaka) overview cards 1 and 2.
  SELECT count(*), count(DISTINCT visitor_id)
    INTO v_visits_today, v_unique_today
  FROM analytics_page_views
  WHERE view_date = v_today;

  -- Range totals.
  SELECT count(*), count(DISTINCT visitor_id)
    INTO v_visits_range, v_unique_range
  FROM analytics_page_views
  WHERE view_date BETWEEN p_from AND p_to;

  -- Download-click totals (separate metric; never merged into visits above).
  -- Clicks count every physical click row; unique download visitors are the
  -- distinct identified visitor_ids behind those clicks.
  SELECT count(*), count(DISTINCT visitor_id)
    INTO v_downloads_today, v_download_visitors_today
  FROM analytics_download_clicks
  WHERE click_date = v_today;

  SELECT count(*), count(DISTINCT visitor_id)
    INTO v_downloads_range, v_download_visitors_range
  FROM analytics_download_clicks
  WHERE click_date BETWEEN p_from AND p_to;

  -- New / returning cohorts, computed over one grouped pass so each visitor is
  -- evaluated exactly once. days_in_range >= 2 is what recognises a visitor who
  -- arrived inside the range and came back inside the same range.
  -- LEFT JOIN keeps a visitor counted even if their registry row is missing
  -- (COALESCE then treats them as first seen on their earliest range day, i.e. new).
  SELECT
    count(*) FILTER (WHERE j.first_seen_day BETWEEN p_from AND p_to),
    count(*) FILTER (WHERE j.first_seen_day < p_from OR j.days_in_range >= 2),
    count(*) FILTER (WHERE j.first_seen_day BETWEEN p_from AND p_to AND j.days_in_range >= 2)
  INTO v_new, v_returning, v_overlap
  FROM (
    SELECT
      pv.visitor_id,
      count(DISTINCT pv.view_date) AS days_in_range,
      COALESCE(
        public.analytics_dhaka_day(MIN(v.first_seen_at)),
        MIN(pv.view_date)
      ) AS first_seen_day
    FROM analytics_page_views pv
    LEFT JOIN analytics_visitors v ON v.visitor_id = pv.visitor_id
    WHERE pv.view_date BETWEEN p_from AND p_to
    GROUP BY pv.visitor_id
  ) j;

  RETURN jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'today', v_today, 'timezone', 'Asia/Dhaka'),

    'totalVisitsToday', v_visits_today,
    'uniqueVisitorsToday', v_unique_today,
    'totalVisits', v_visits_range,
    'uniqueVisitors', v_unique_range,
    'newVisitors', v_new,
    'returningVisitors', v_returning,
    'newVisitorsReturning', v_overlap,

    'totalDownloadClicksToday', v_downloads_today,
    'totalDownloadClicks', v_downloads_range,
    'totalUniqueDownloadVisitorsToday', v_download_visitors_today,
    'totalUniqueDownloadVisitors', v_download_visitors_range,

    -- Daily visitor + page-view statistics, zero-filled across the whole range.
    'daily', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object(
                 'date', (p_from + gs.n)::text,
                 'visits', COALESCE(x.visits, 0),
                 'uniqueVisitors', COALESCE(x.unique_visitors, 0),
                 'downloadClicks', COALESCE(dc.downloads, 0)
               )
               ORDER BY gs.n
             )
      FROM generate_series(0, (p_to - p_from)::int) AS gs(n)
      LEFT JOIN (
        SELECT view_date, count(*) AS visits, count(DISTINCT visitor_id) AS unique_visitors
        FROM analytics_page_views
        WHERE view_date BETWEEN p_from AND p_to
        GROUP BY view_date
      ) x ON x.view_date = p_from + gs.n
      LEFT JOIN (
        SELECT click_date, count(*) AS downloads
        FROM analytics_download_clicks
        WHERE click_date BETWEEN p_from AND p_to
        GROUP BY click_date
      ) dc ON dc.click_date = p_from + gs.n
    ), '[]'::jsonb),

    -- Top viewed pages (product detail pages are reported separately).
    'topPages', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object('path', y.path, 'visits', y.visits, 'visitors', y.visitors)
               ORDER BY y.rn
             )
      FROM (
        SELECT page_path AS path,
               count(*) AS visits,
               count(DISTINCT visitor_id) AS visitors,
               row_number() OVER (ORDER BY count(*) DESC, page_path) AS rn
        FROM analytics_page_views
        WHERE view_date BETWEEN p_from AND p_to
          AND product_slug IS NULL
        GROUP BY page_path
        ORDER BY rn
        LIMIT 10
      ) y
    ), '[]'::jsonb),

    -- Top products: page views and download clicks reported side by side.
    -- Slugs are unioned from both tables so a product that was clicked from
    -- a catalog card (download recorded, product page never viewed) still
    -- appears. Ranking is exactly the original one (visits DESC, slug), so
    -- existing dashboard order is unchanged; download-only products (0
    -- visits) sort by slug among themselves.
    'topProducts', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object('slug', y.slug, 'title', y.title, 'visits', y.visits, 'visitors', y.visitors, 'downloadClicks', y.downloads, 'downloadVisitors', y.download_visitors)
               ORDER BY y.rn
             )
      FROM (
        SELECT z.slug,
               z.title,
               z.visits,
               z.visitors,
               z.downloads,
               z.download_visitors,
               row_number() OVER (ORDER BY z.visits DESC, z.slug) AS rn
        FROM (
          SELECT s.slug,
                 COALESCE(NULLIF(TRIM(p.title), ''), s.slug) AS title,
                 COALESCE(v.visits, 0) AS visits,
                 COALESCE(v.visitors, 0) AS visitors,
                 COALESCE(d.downloads, 0) AS downloads,
                 COALESCE(d.download_visitors, 0) AS download_visitors
          FROM (
            SELECT product_slug AS slug
            FROM analytics_page_views
            WHERE view_date BETWEEN p_from AND p_to
              AND product_slug IS NOT NULL
            UNION
            SELECT product_slug AS slug
            FROM analytics_download_clicks
            WHERE click_date BETWEEN p_from AND p_to
          ) s
          LEFT JOIN products p ON p.slug = s.slug
          LEFT JOIN (
            SELECT product_slug AS slug,
                   count(*) AS visits,
                   count(DISTINCT visitor_id) AS visitors
            FROM analytics_page_views
            WHERE view_date BETWEEN p_from AND p_to
              AND product_slug IS NOT NULL
            GROUP BY product_slug
          ) v ON v.slug = s.slug
          LEFT JOIN (
            SELECT product_slug AS slug,
                   count(*) AS downloads,
                   count(DISTINCT visitor_id) AS download_visitors
            FROM analytics_download_clicks
            WHERE click_date BETWEEN p_from AND p_to
            GROUP BY product_slug
          ) d ON d.slug = s.slug
        ) z
        ORDER BY z.visits DESC, z.slug
        LIMIT 10
      ) y
    ), '[]'::jsonb),

    -- Traffic sources (referral hostname only; '(direct)' when absent).
    'sources', COALESCE((
      SELECT jsonb_agg(
               jsonb_build_object('referrer', y.referrer, 'visits', y.visits, 'visitors', y.visitors)
               ORDER BY y.rn
             )
      FROM (
        SELECT COALESCE(NULLIF(referrer_domain, ''), '(direct)') AS referrer,
               count(*) AS visits,
               count(DISTINCT visitor_id) AS visitors,
               row_number() OVER (ORDER BY count(*) DESC, COALESCE(NULLIF(referrer_domain, ''), '(direct)')) AS rn
        FROM analytics_page_views
        WHERE view_date BETWEEN p_from AND p_to
        GROUP BY COALESCE(NULLIF(referrer_domain, ''), '(direct)')
        ORDER BY rn
        LIMIT 10
      ) y
    ), '[]'::jsonb)
  );
END;
$function$
;

-- Function: approve_membership_payment
CREATE OR REPLACE FUNCTION public.approve_membership_payment(p_payment_id uuid, p_admin_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_pay RECORD;
  v_vendor RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;

  SELECT * INTO v_pay FROM public.membership_payments
  WHERE id = p_payment_id FOR UPDATE;

  IF v_pay.id IS NULL THEN
    RAISE EXCEPTION 'Membership payment not found';
  END IF;

  -- Idempotent: already approved -> return current state
  IF v_pay.status = 'approved' THEN
    RETURN jsonb_build_object('success', true, 'status', 'approved', 'idempotent', true);
  END IF;

  IF v_pay.status <> 'paid_pending_review' THEN
    RAISE EXCEPTION 'Payment is not awaiting approval (status: %)', v_pay.status;
  END IF;

  -- Ownership: payment must belong to the vendor being upgraded
  SELECT * INTO v_vendor FROM public.vendors WHERE id = v_pay.vendor_id FOR UPDATE;
  IF v_vendor.id IS NULL OR v_vendor.user_id <> v_pay.user_id THEN
    RAISE EXCEPTION 'Vendor/payment ownership mismatch';
  END IF;

  -- Apply plan + preset permissions (exact PLAN_PRESETS values)
  UPDATE public.vendors
  SET membership_plan = v_pay.plan,
      product_limit = CASE v_pay.plan
        WHEN 'basic' THEN 5 WHEN 'premium' THEN 25 WHEN 'pro' THEN 100 ELSE product_limit END,
      product_priority = CASE v_pay.plan
        WHEN 'basic' THEN 0 WHEN 'premium' THEN 5 WHEN 'pro' THEN 10 ELSE product_priority END,
      whatsapp_enabled = true,
      profile_picture_enabled = true,
      cover_photo_enabled = CASE WHEN v_pay.plan = 'basic' THEN false ELSE true END,
      showcase_enabled = CASE WHEN v_pay.plan = 'pro' THEN true ELSE false END,
      downloadable_enabled = CASE WHEN v_pay.plan = 'basic' THEN false ELSE true END,
      updated_at = now()
  WHERE id = v_pay.vendor_id;

  UPDATE public.membership_payments
  SET status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      admin_notes = p_admin_notes
  WHERE id = p_payment_id;

  RETURN jsonb_build_object('success', true, 'status', 'approved', 'plan', v_pay.plan);
END;
$function$
;

-- Function: enforce_order_item_guard
CREATE OR REPLACE FUNCTION public.enforce_order_item_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    NEW.order_id := OLD.order_id;
    NEW.product_id := OLD.product_id;
    NEW.unit_price_cents := OLD.unit_price_cents;
    NEW.vendor_id := OLD.vendor_id;
    NEW.vendor_payout_cents := OLD.vendor_payout_cents;
  END IF;
  RETURN NEW;
END;
$function$
;

-- Function: enforce_order_update_guard
CREATE OR REPLACE FUNCTION public.enforce_order_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    IF OLD.customer_id = auth.uid() AND OLD.status = 'pending_payment' AND NEW.status = 'cancelled' THEN
      NEW.status := 'cancelled';
    ELSE
      NEW.status := OLD.status;
      NEW.total_amount_cents := OLD.total_amount_cents;
      NEW.customer_id := OLD.customer_id;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$
;

-- Function: enforce_profile_update_guard
CREATE OR REPLACE FUNCTION public.enforce_profile_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    -- 1. Global Identity Immutability
    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Profile ID cannot be changed';
    END IF;

    IF NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Profile email cannot be changed directly';
    END IF;

    -- 2. Sole Admin Account Protection
    IF OLD.id = 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'::uuid THEN

        -- Block other authenticated users
        IF auth.uid() IS NOT NULL AND auth.uid() <> OLD.id THEN
            RAISE EXCEPTION 'Unauthorized attempt to modify the Admin account';
        END IF;

        -- SQL Editor: allow role elevation, freeze personal fields
        IF auth.uid() IS NULL THEN
            IF NEW.full_name IS DISTINCT FROM OLD.full_name
               OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url
               OR NEW.phone IS DISTINCT FROM OLD.phone THEN
                RAISE EXCEPTION 'Admin personal fields cannot be modified in a database session';
            END IF;

            NEW.role := 'admin';
            NEW.updated_at := now();
            RETURN NEW;
        END IF;

        -- Admin updating own profile
        NEW.role := 'admin';
        NEW.updated_at := now();
        RETURN NEW;
    END IF;

    -- 3. Prevent additional Admin accounts
    IF NEW.role = 'admin' THEN
        RAISE EXCEPTION 'Additional admin accounts cannot be created';
    END IF;

    -- 4. Prevent users from changing their own role
    IF auth.uid() = OLD.id AND NOT public.is_admin() THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'You cannot change your own role';
        END IF;
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$function$
;

-- Function: enforce_single_primary_download
CREATE OR REPLACE FUNCTION public.enforce_single_primary_download()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NEW.is_primary THEN
        -- Set all other sources for this product to non-primary
        UPDATE public.product_download_sources
        SET is_primary = false, updated_at = now()
        WHERE product_id = NEW.product_id AND id != NEW.id;
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END;
$function$
;

-- Function: enforce_vendor_update_guard
CREATE OR REPLACE FUNCTION public.enforce_vendor_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    NEW.status := OLD.status;
    NEW.commission_rate := OLD.commission_rate;
    NEW.user_id := OLD.user_id;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$
;

-- Function: get_product_download_sources_admin
CREATE OR REPLACE FUNCTION public.get_product_download_sources_admin(p_product_id uuid)
 RETURNS TABLE(id uuid, provider download_provider, display_name text, priority integer, is_primary boolean, status download_source_status, config jsonb, direct_download_url text, file_name text, file_size_bytes bigint, checksum_sha256 text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        pds.id,
        pds.provider,
        pds.display_name,
        pds.priority,
        pds.is_primary,
        pds.status,
        pds.config,
        pds.direct_download_url,
        pds.file_name,
        pds.file_size_bytes,
        pds.checksum_sha256
    FROM public.product_download_sources pds
    WHERE pds.product_id = p_product_id
      AND pds.status = 'active'
    ORDER BY pds.priority ASC, pds.created_at ASC;
END;
$function$
;

-- Function: get_product_download_sources_public
CREATE OR REPLACE FUNCTION public.get_product_download_sources_public(p_product_id uuid)
 RETURNS TABLE(id uuid, provider download_provider, display_name text, priority integer, is_primary boolean, status download_source_status, direct_download_url text, file_name text, file_size_bytes bigint, checksum_sha256 text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        pds.id,
        pds.provider,
        pds.display_name,
        pds.priority,
        pds.is_primary,
        pds.status,
        pds.direct_download_url,
        pds.file_name,
        pds.file_size_bytes,
        pds.checksum_sha256
    FROM public.product_download_sources pds
    WHERE pds.product_id = p_product_id
      AND pds.status = 'active'
    ORDER BY pds.priority ASC, pds.created_at ASC;
END;
$function$
;

-- Function: handle_new_user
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
    COALESCE(NEW.profile->>'name', NEW.metadata->>'name', ''),
    'customer' -- Role is hardcoded to customer; metadata cannot escalate privileges
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$
;

-- Function: is_admin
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

-- Function: is_vendor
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

-- Function: log_storage_egress
CREATE OR REPLACE FUNCTION public.log_storage_egress(p_bucket_name text, p_object_path text, p_bytes_transferred bigint, p_product_id uuid DEFAULT NULL::uuid, p_download_source_id uuid DEFAULT NULL::uuid, p_downloaded_by uuid DEFAULT NULL::uuid, p_user_agent text DEFAULT NULL::text, p_referrer text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_current_usage BIGINT;
    v_quota BIGINT;
    v_threshold NUMERIC(5,2);
    v_alert_triggered BOOLEAN;
BEGIN
    -- Insert egress log
    INSERT INTO public.storage_egress_logs (
        bucket_name,
        object_path,
        bytes_transferred,
        product_id,
        download_source_id,
        downloaded_by,
        user_agent,
        referrer
    ) VALUES (
        p_bucket_name,
        p_object_path,
        p_bytes_transferred,
        p_product_id,
        p_download_source_id,
        p_downloaded_by,
        p_user_agent,
        p_referrer
    );
    
    -- Check if we have a quota alert configured for this bucket
    SELECT quota_bytes, used_bytes, threshold_percent, alert_triggered
    INTO v_quota, v_current_usage, v_threshold, v_alert_triggered
    FROM public.storage_quota_alerts
    WHERE bucket_name = p_bucket_name;
    
    IF FOUND THEN
        -- Update usage
        v_current_usage := v_current_usage + p_bytes_transferred;
        
        UPDATE public.storage_quota_alerts
        SET used_bytes = v_current_usage,
            updated_at = now()
        WHERE bucket_name = p_bucket_name;
        
        -- Check if threshold exceeded
        IF NOT v_alert_triggered AND v_quota > 0 AND v_current_usage >= (v_quota * v_threshold / 100.0) THEN
            UPDATE public.storage_quota_alerts
            SET alert_triggered = true,
                alert_sent_at = now(),
                updated_at = now()
            WHERE bucket_name = p_bucket_name;
            
            -- Notification would be handled by external monitoring or pg_notify
            PERFORM pg_notify('storage_quota_alert', jsonb_build_object(
                'bucket', p_bucket_name,
                'used_bytes', v_current_usage,
                'quota_bytes', v_quota,
                'threshold_percent', v_threshold,
                'usage_percent', round((v_current_usage::numeric / v_quota::numeric) * 100, 2)
            )::text);
        END IF;
    END IF;
END;
$function$
;

-- Function: recalculate_order_total
CREATE OR REPLACE FUNCTION public.recalculate_order_total()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- If UPDATE modified order_id, recalculate BOTH the old and new orders
  IF TG_OP = 'UPDATE' AND OLD.order_id IS DISTINCT FROM NEW.order_id THEN
    UPDATE public.orders
    SET total_amount_cents = (
      SELECT COALESCE(SUM(unit_price_cents), 0) FROM public.order_items WHERE order_id = OLD.order_id
    ), updated_at = now()
    WHERE id = OLD.order_id;

    UPDATE public.orders
    SET total_amount_cents = (
      SELECT COALESCE(SUM(unit_price_cents), 0) FROM public.order_items WHERE order_id = NEW.order_id
    ), updated_at = now()
    WHERE id = NEW.order_id;

  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.orders
    SET total_amount_cents = (
      SELECT COALESCE(SUM(unit_price_cents), 0) FROM public.order_items WHERE order_id = OLD.order_id
    ), updated_at = now()
    WHERE id = OLD.order_id;

  ELSE
    -- INSERT or normal UPDATE (unit_price_cents modified without order_id change)
    UPDATE public.orders
    SET total_amount_cents = (
      SELECT COALESCE(SUM(unit_price_cents), 0) FROM public.order_items WHERE order_id = NEW.order_id
    ), updated_at = now()
    WHERE id = NEW.order_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$
;

-- Function: reject_membership_payment
CREATE OR REPLACE FUNCTION public.reject_membership_payment(p_payment_id uuid, p_admin_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  v_pay RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;

  SELECT * INTO v_pay FROM public.membership_payments
  WHERE id = p_payment_id FOR UPDATE;

  IF v_pay.id IS NULL THEN
    RAISE EXCEPTION 'Membership payment not found';
  END IF;

  IF v_pay.status = 'rejected' THEN
    RETURN jsonb_build_object('success', true, 'status', 'rejected', 'idempotent', true);
  END IF;

  IF v_pay.status <> 'paid_pending_review' THEN
    RAISE EXCEPTION 'Payment is not awaiting approval (status: %)', v_pay.status;
  END IF;

  UPDATE public.membership_payments
  SET status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      admin_notes = p_admin_notes
  WHERE id = p_payment_id;

  RETURN jsonb_build_object('success', true, 'status', 'rejected');
END;
$function$
;

-- Function: request_seller_withdrawal
CREATE OR REPLACE FUNCTION public.request_seller_withdrawal(p_vendor_id uuid, p_amount_bdt numeric, p_payment_method text, p_account_number text, p_account_details jsonb DEFAULT '{}'::jsonb)
 RETURNS seller_withdrawals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
    v_caller_uid UUID;
    v_vendor_owner_uid UUID;
    v_vendor_status TEXT;
    v_total_earned_cents NUMERIC;
    v_encumbered_cents NUMERIC;
    v_available_cents NUMERIC;
    v_request_cents NUMERIC;
    v_clean_account_number TEXT;
    v_clean_payment_method TEXT;
    v_new_record public.seller_withdrawals;
BEGIN
    v_caller_uid := auth.uid();
    IF v_caller_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_vendor_id IS NULL THEN
        RAISE EXCEPTION 'Vendor ID cannot be null.';
    END IF;

    IF p_amount_bdt IS NULL OR p_amount_bdt = 'NaN'::numeric THEN
        RAISE EXCEPTION 'Withdrawal amount must be a valid positive number between 0.01 and 10,000,000.00 BDT with at most 2 decimal places.';
    END IF;

    IF p_amount_bdt <= 0.00 OR p_amount_bdt > 10000000.00 OR scale(p_amount_bdt) > 2 THEN
        RAISE EXCEPTION 'Withdrawal amount must be a valid positive number between 0.01 and 10,000,000.00 BDT with at most 2 decimal places.';
    END IF;

    -- Explicit NULL guard before string transformations
    IF p_payment_method IS NULL THEN
        RAISE EXCEPTION 'Payment method cannot be null.';
    END IF;

    v_clean_payment_method := lower(trim(p_payment_method));
    IF v_clean_payment_method NOT IN ('bkash', 'nagad', 'bank') THEN
        RAISE EXCEPTION 'Invalid payment method: %. Allowed methods are bkash, nagad, bank.', p_payment_method;
    END IF;

    -- Explicit NULL guard before string transformations
    IF p_account_number IS NULL THEN
        RAISE EXCEPTION 'Account number cannot be null.';
    END IF;

    v_clean_account_number := trim(p_account_number);
    IF length(v_clean_account_number) = 0 THEN
        RAISE EXCEPTION 'Account number is required.';
    END IF;

    IF p_account_details IS NOT NULL AND jsonb_typeof(p_account_details) != 'object' THEN
        RAISE EXCEPTION 'Account details must be a valid JSON object.';
    END IF;

    -- Step 1: Acquire exclusive lock on vendor and verify ownership & status
    SELECT user_id, status 
    INTO v_vendor_owner_uid, v_vendor_status
    FROM public.vendors
    WHERE id = p_vendor_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vendor profile not found.';
    END IF;

    IF v_vendor_owner_uid IS DISTINCT FROM v_caller_uid THEN
        RAISE EXCEPTION 'Unauthorized: Caller does not own this vendor profile.';
    END IF;

    IF v_vendor_status IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'Vendor profile is not eligible for withdrawals (status: %). Only approved vendors may withdraw.', v_vendor_status;
    END IF;

    -- Step 2: Calculate dynamic BDT balance in numeric cents
    SELECT COALESCE(SUM(oi.vendor_payout_cents), 0)
    INTO v_total_earned_cents
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE oi.vendor_id = p_vendor_id
      AND o.status = 'completed'
      AND o.currency = 'BDT';

    -- Encumbered amount includes pending, approved, and paid withdrawals
    SELECT COALESCE(SUM(ROUND(amount_bdt * 100)), 0)
    INTO v_encumbered_cents
    FROM public.seller_withdrawals
    WHERE vendor_id = p_vendor_id
      AND status IN ('pending', 'approved', 'paid');

    v_available_cents := v_total_earned_cents - v_encumbered_cents;
    v_request_cents := ROUND(p_amount_bdt * 100);

    IF v_request_cents > v_available_cents THEN
        RAISE EXCEPTION 'Insufficient balance: available balance is % BDT.', (v_available_cents / 100.0)::NUMERIC(12, 2);
    END IF;

    -- Step 3: Insert withdrawal request
    INSERT INTO public.seller_withdrawals (
        vendor_id,
        amount_bdt,
        payment_method,
        account_number,
        account_details,
        status,
        created_at,
        updated_at
    ) VALUES (
        p_vendor_id,
        p_amount_bdt::NUMERIC(12, 2),
        v_clean_payment_method,
        v_clean_account_number,
        COALESCE(p_account_details, '{}'::jsonb),
        'pending',
        now(),
        now()
    )
    RETURNING * INTO v_new_record;

    RETURN v_new_record;
END;
$function$
;

-- Function: validate_order_item_data
CREATE OR REPLACE FUNCTION public.validate_order_item_data()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_product public.products%ROWTYPE;
  v_order_status TEXT;
  v_comm NUMERIC(5,2);
BEGIN
  -- 1. Ensure parent order exists, is owned by auth.uid(), and is pending_payment
  SELECT status INTO v_order_status
  FROM public.orders
  WHERE id = NEW.order_id AND (customer_id = auth.uid() OR public.is_admin());

  IF v_order_status IS NULL OR v_order_status != 'pending_payment' THEN
    RAISE EXCEPTION 'Order item insertion denied: order does not exist or is not in pending_payment state';
  END IF;

  -- 2. Fetch authoritative product details from database
  SELECT * INTO v_product
  FROM public.products
  WHERE id = NEW.product_id AND status = 'published';

  IF v_product.id IS NULL THEN
    RAISE EXCEPTION 'Referenced product is not published or does not exist';
  END IF;

  -- 3. Overwrite client payload with authoritative server price and vendor
  NEW.unit_price_cents := v_product.price_cents;
  NEW.vendor_id := v_product.vendor_id;

  SELECT COALESCE(commission_rate, 15.00) INTO v_comm
  FROM public.vendors
  WHERE id = v_product.vendor_id;

  NEW.vendor_payout_cents := ROUND(v_product.price_cents * (1 - (v_comm / 100.0)));

  RETURN NEW;
END;
$function$
;

-- Function: verify_manual_payment
CREATE OR REPLACE FUNCTION public.verify_manual_payment(p_submission_id uuid, p_decision text, p_admin_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_sub RECORD;
  v_item RECORD;
  v_raw_key TEXT;
  v_key_hash TEXT;
  v_prefix TEXT;
  v_licenses_count INT := 0;
BEGIN
  -- Strict Admin Check
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: Admin privileges required';
  END IF;

  IF p_decision NOT IN ('verified', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: must be verified or rejected';
  END IF;

  -- Exclusively lock submission row
  SELECT * INTO v_sub
  FROM public.manual_payment_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF v_sub.id IS NULL THEN
    RAISE EXCEPTION 'Payment submission not found';
  END IF;

  -- Idempotency check: if already processed, return existing state
  IF v_sub.status = p_decision THEN
    RETURN jsonb_build_object('success', true, 'status', v_sub.status, 'order_id', v_sub.order_id, 'idempotent', true);
  END IF;

  IF p_decision = 'rejected' THEN
    UPDATE public.manual_payment_submissions
    SET status = 'rejected',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        admin_notes = p_admin_notes
    WHERE id = p_submission_id;

    UPDATE public.orders
    SET status = 'cancelled',
        updated_at = now()
    WHERE id = v_sub.order_id;

    RETURN jsonb_build_object('success', true, 'status', 'rejected', 'order_id', v_sub.order_id);
  END IF;

  -- DECISION = 'verified': Lock and update order
  UPDATE public.manual_payment_submissions
  SET status = 'verified',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      admin_notes = p_admin_notes
  WHERE id = p_submission_id;

  UPDATE public.orders
  SET status = 'completed',
      updated_at = now()
  WHERE id = v_sub.order_id;

  -- Mint unique licenses for each order item (idempotent ON CONFLICT DO NOTHING)
  FOR v_item IN (SELECT * FROM public.order_items WHERE order_id = v_sub.order_id) LOOP
    v_raw_key := 'BEEE-' || upper(encode(gen_random_bytes(2), 'hex')) || '-' ||
                            upper(encode(gen_random_bytes(2), 'hex')) || '-' ||
                            upper(encode(gen_random_bytes(2), 'hex')) || '-' ||
                            upper(encode(gen_random_bytes(2), 'hex'));
    v_key_hash := encode(digest(v_raw_key, 'sha256'), 'hex');
    v_prefix := substring(v_raw_key from 1 for 9);

    INSERT INTO public.licenses (
      order_id,
      customer_id,
      product_id,
      license_key_hash,
      key_prefix,
      status,
      max_activations,
      current_activations,
      grace_period_days
    ) VALUES (
      v_sub.order_id,
      (SELECT customer_id FROM public.orders WHERE id = v_sub.order_id),
      v_item.product_id,
      v_key_hash,
      v_prefix,
      'active',
      2,
      0,
      7
    )
    ON CONFLICT (order_id, product_id) DO NOTHING;

    v_licenses_count := v_licenses_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true, 
    'status', 'verified', 
    'order_id', v_sub.order_id, 
    'licenses_issued', v_licenses_count
  );
END;
$function$
;

-- Sequences
CREATE SEQUENCE IF NOT EXISTS analytics_download_clicks_id_seq START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS analytics_page_views_id_seq START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 NO CYCLE;

-- Views
-- View: public_software_releases
CREATE OR REPLACE VIEW public_software_releases AS  SELECT sr.id,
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

-- View: public_vendors
CREATE OR REPLACE VIEW public_vendors AS  SELECT vendors.id,
    vendors.store_name,
    vendors.slug,
    vendors.bio,
    vendors.cover_url,
    vendors.created_at
   FROM vendors
  WHERE (vendors.status = 'active'::text);


