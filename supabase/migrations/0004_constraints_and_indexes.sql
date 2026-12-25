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

-- FILE 0004 - Constraints (103) and explicit indexes (43).
-- Source: 04-constraints.json (pg_get_constraintdef) and 25-full-schema-export.sql.
-- Emission order is deliberate: PK -> UNIQUE -> CHECK -> FK. Every primary key is added
-- before any foreign key, so each FK target is already keyed regardless of table order.
-- The 37 constraint-backed rows inside 05-indexes.json are NOT recreated as indexes;
-- they are the physical indexes of the PK/UNIQUE constraints below.

-- ---- 4.1 Primary keys (20) - ABSENT from the export, present in 04 ----
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT analytics_download_clicks_pkey PRIMARY KEY (id);
ALTER TABLE public.analytics_page_views ADD CONSTRAINT analytics_page_views_pkey PRIMARY KEY (id);
ALTER TABLE public.analytics_visitors ADD CONSTRAINT analytics_visitors_pkey PRIMARY KEY (visitor_id);
ALTER TABLE public.categories ADD CONSTRAINT categories_pkey PRIMARY KEY (id);
ALTER TABLE public.free_download_controls ADD CONSTRAINT free_download_controls_pkey PRIMARY KEY (id);
ALTER TABLE public.license_activations ADD CONSTRAINT license_activations_pkey PRIMARY KEY (id);
ALTER TABLE public.licenses ADD CONSTRAINT licenses_pkey PRIMARY KEY (id);
ALTER TABLE public.manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_pkey PRIMARY KEY (id);
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_pkey PRIMARY KEY (id);
ALTER TABLE public.order_items ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);
ALTER TABLE public.orders ADD CONSTRAINT orders_pkey PRIMARY KEY (id);
ALTER TABLE public.product_download_sources ADD CONSTRAINT product_download_sources_pkey PRIMARY KEY (id);
ALTER TABLE public.products ADD CONSTRAINT products_pkey PRIMARY KEY (id);
ALTER TABLE public.profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_pkey PRIMARY KEY (id);
ALTER TABLE public.site_settings ADD CONSTRAINT site_settings_pkey PRIMARY KEY (key);
ALTER TABLE public.software_releases ADD CONSTRAINT software_releases_pkey PRIMARY KEY (id);
ALTER TABLE public.storage_egress_logs ADD CONSTRAINT storage_egress_logs_pkey PRIMARY KEY (id);
ALTER TABLE public.storage_quota_alerts ADD CONSTRAINT storage_quota_alerts_pkey PRIMARY KEY (id);
ALTER TABLE public.vendors ADD CONSTRAINT vendors_pkey PRIMARY KEY (id);

-- ---- 4.2 Unique constraints (13) ----
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT uq_adc_click_id UNIQUE (click_id);
ALTER TABLE public.analytics_page_views ADD CONSTRAINT uq_analytics_pv_visitor_path_day UNIQUE (visitor_id, page_path, view_date);
ALTER TABLE public.categories ADD CONSTRAINT categories_slug_key UNIQUE (slug);
ALTER TABLE public.license_activations ADD CONSTRAINT uq_license_machine UNIQUE (license_id, machine_fingerprint);
ALTER TABLE public.licenses ADD CONSTRAINT uq_order_product_license UNIQUE (order_id, product_id);
ALTER TABLE public.licenses ADD CONSTRAINT licenses_license_key_hash_key UNIQUE (license_key_hash);
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_reference_key UNIQUE (reference);
ALTER TABLE public.orders ADD CONSTRAINT orders_order_number_key UNIQUE (order_number);
ALTER TABLE public.products ADD CONSTRAINT products_slug_key UNIQUE (slug);
ALTER TABLE public.software_releases ADD CONSTRAINT uq_product_release_version UNIQUE (product_id, version_str);
ALTER TABLE public.storage_quota_alerts ADD CONSTRAINT uq_bucket_alert UNIQUE (bucket_name);
ALTER TABLE public.vendors ADD CONSTRAINT vendors_user_id_key UNIQUE (user_id);
ALTER TABLE public.vendors ADD CONSTRAINT vendors_slug_key UNIQUE (slug);

-- ---- 4.3 Check constraints (42) - ABSENT from the export, present in 04 ----
-- These are real data-integrity rules the full schema dump silently drops, e.g.
-- seller_withdrawals_amount_bdt_check and membership_payments_status_check.
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT ck_adc_click_date CHECK (((click_date >= '2020-01-01'::date) AND (click_date <= '2100-12-31'::date)));
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT ck_adc_click_id CHECK ((click_id ~ '^[0-9a-f-]{36}$'::text));
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT ck_adc_product_slug CHECK ((product_slug ~ '^[a-z0-9-]{1,200}$'::text));
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT ck_adc_provider CHECK (((provider IS NULL) OR (provider ~ '^[a-z0-9_]{1,64}$'::text)));
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT ck_adc_visitor_id CHECK (((visitor_id IS NULL) OR (visitor_id ~ '^[0-9a-f]{32}$'::text)));
ALTER TABLE public.analytics_page_views ADD CONSTRAINT ck_analytics_pv_page_path CHECK ((page_path ~ '^/[^[:cntrl:][:space:]]{0,199}$'::text));
ALTER TABLE public.analytics_page_views ADD CONSTRAINT ck_analytics_pv_product_slug CHECK (((product_slug IS NULL) OR (product_slug ~ '^[a-z0-9-]{1,200}$'::text)));
ALTER TABLE public.analytics_page_views ADD CONSTRAINT ck_analytics_pv_referrer_domain CHECK (((referrer_domain IS NULL) OR (referrer_domain ~ '^[a-z0-9.-]{1,253}$'::text)));
ALTER TABLE public.analytics_page_views ADD CONSTRAINT ck_analytics_pv_view_date CHECK (((view_date >= '2020-01-01'::date) AND (view_date <= '2100-12-31'::date)));
ALTER TABLE public.analytics_page_views ADD CONSTRAINT ck_analytics_pv_visitor_id CHECK ((visitor_id ~ '^[0-9a-f]{32}$'::text));
ALTER TABLE public.analytics_visitors ADD CONSTRAINT ck_analytics_visitor_id CHECK ((visitor_id ~ '^[0-9a-f]{32}$'::text));
ALTER TABLE public.analytics_visitors ADD CONSTRAINT ck_analytics_visitor_referrer CHECK (((first_referrer_domain IS NULL) OR (first_referrer_domain ~ '^[a-z0-9.-]{1,253}$'::text)));
ALTER TABLE public.licenses ADD CONSTRAINT licenses_current_activations_check CHECK ((current_activations >= 0));
ALTER TABLE public.licenses ADD CONSTRAINT licenses_grace_period_days_check CHECK ((grace_period_days >= 0));
ALTER TABLE public.licenses ADD CONSTRAINT licenses_max_activations_check CHECK ((max_activations >= 1));
ALTER TABLE public.licenses ADD CONSTRAINT licenses_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'revoked'::text, 'expired'::text])));
ALTER TABLE public.manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_payment_channel_check CHECK ((payment_channel = ANY (ARRAY['bkash'::text, 'nagad'::text, 'bank'::text])));
ALTER TABLE public.manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_status_check CHECK ((status = ANY (ARRAY['submitted'::text, 'verified'::text, 'rejected'::text])));
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_amount_bdt_check CHECK ((amount_bdt > (0)::numeric));
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_plan_check CHECK ((plan = ANY (ARRAY['basic'::text, 'premium'::text, 'pro'::text])));
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid_pending_review'::text, 'approved'::text, 'rejected'::text, 'failed'::text])));
ALTER TABLE public.order_items ADD CONSTRAINT order_items_unit_price_cents_check CHECK ((unit_price_cents >= 0));
ALTER TABLE public.orders ADD CONSTRAINT orders_payment_method_check CHECK ((payment_method = ANY (ARRAY['bkash_manual'::text, 'nagad_manual'::text, 'bank_manual'::text, 'gateway_modular'::text])));
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK ((status = ANY (ARRAY['pending_payment'::text, 'under_review'::text, 'completed'::text, 'cancelled'::text, 'refunded'::text])));
ALTER TABLE public.orders ADD CONSTRAINT orders_total_amount_cents_check CHECK ((total_amount_cents >= 0));
ALTER TABLE public.products ADD CONSTRAINT products_price_cents_check CHECK ((price_cents >= 0));
ALTER TABLE public.products ADD CONSTRAINT products_product_type_check CHECK ((product_type = ANY (ARRAY['free'::text, 'premium'::text, 'cep_extension'::text, 'script'::text, 'standalone'::text, 'plugin'::text])));
ALTER TABLE public.products ADD CONSTRAINT products_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending_review'::text, 'published'::text, 'archived'::text])));
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['customer'::text, 'vendor'::text, 'admin'::text])));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_account_details_check CHECK ((jsonb_typeof(account_details) = 'object'::text));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_account_number_check CHECK ((length(TRIM(BOTH FROM account_number)) > 0));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_amount_bdt_check CHECK (((amount_bdt <> 'NaN'::numeric) AND (amount_bdt > 0.00) AND (amount_bdt <= 10000000.00)));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_paid_reference_check CHECK (((status <> 'paid'::text) OR ((status = 'paid'::text) AND (transaction_reference IS NOT NULL) AND (length(TRIM(BOTH FROM transaction_reference)) > 0))));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_payment_method_check CHECK ((payment_method = ANY (ARRAY['bkash'::text, 'nagad'::text, 'bank'::text])));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_processed_check CHECK ((((status = 'pending'::text) AND (processed_at IS NULL) AND (processed_by IS NULL)) OR ((status <> 'pending'::text) AND (processed_at IS NOT NULL))));
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'paid'::text, 'rejected'::text])));
ALTER TABLE public.vendors ADD CONSTRAINT chk_vendors_free_basic_status CHECK ((free_basic_status = ANY (ARRAY['inherit'::text, 'granted'::text, 'revoked'::text])));
ALTER TABLE public.vendors ADD CONSTRAINT vendors_commission_rate_check CHECK (((commission_rate >= (0)::numeric) AND (commission_rate <= (100)::numeric)));
ALTER TABLE public.vendors ADD CONSTRAINT vendors_membership_plan_check CHECK ((membership_plan = ANY (ARRAY['basic'::text, 'premium'::text, 'pro'::text, 'custom'::text])));
ALTER TABLE public.vendors ADD CONSTRAINT vendors_product_limit_check CHECK ((product_limit >= 0));
ALTER TABLE public.vendors ADD CONSTRAINT vendors_product_priority_check CHECK ((product_priority >= 0));
ALTER TABLE public.vendors ADD CONSTRAINT vendors_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'suspended'::text])));

-- ---- 4.4 Foreign keys (28) ----
-- RUNTIME CHECK REQUIRED (U-1): 10 of these reference auth.users. Supabase restricts
--   writes to the auth schema, and whether the migration role may hold a foreign key
--   and a trigger on auth.users was NOT verifiable from the exports.
--   auth.users targets: profiles CASCADE, vendors RESTRICT, orders RESTRICT, licenses
--   RESTRICT, membership_payments RESTRICT + NO ACTION, manual_payment_submissions SET
--   NULL, free_download_controls SET NULL, seller_withdrawals SET NULL, storage_egress_logs SET NULL.
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT analytics_download_clicks_download_source_id_fkey FOREIGN KEY (download_source_id) REFERENCES product_download_sources(id) ON DELETE SET NULL;
ALTER TABLE public.analytics_download_clicks ADD CONSTRAINT analytics_download_clicks_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
ALTER TABLE public.free_download_controls ADD CONSTRAINT free_download_controls_paused_by_fkey FOREIGN KEY (paused_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.license_activations ADD CONSTRAINT license_activations_license_id_fkey FOREIGN KEY (license_id) REFERENCES licenses(id) ON DELETE CASCADE;
ALTER TABLE public.licenses ADD CONSTRAINT licenses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.licenses ADD CONSTRAINT licenses_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
ALTER TABLE public.licenses ADD CONSTRAINT licenses_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE public.manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE public.manual_payment_submissions ADD CONSTRAINT manual_payment_submissions_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.membership_payments ADD CONSTRAINT membership_payments_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_release_id_fkey FOREIGN KEY (release_id) REFERENCES software_releases(id) ON DELETE SET NULL;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
ALTER TABLE public.orders ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.product_download_sources ADD CONSTRAINT product_download_sources_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE public.products ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE public.products ADD CONSTRAINT products_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.seller_withdrawals ADD CONSTRAINT seller_withdrawals_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
ALTER TABLE public.software_releases ADD CONSTRAINT software_releases_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE public.storage_egress_logs ADD CONSTRAINT storage_egress_logs_download_source_id_fkey FOREIGN KEY (download_source_id) REFERENCES product_download_sources(id) ON DELETE SET NULL;
ALTER TABLE public.storage_egress_logs ADD CONSTRAINT storage_egress_logs_downloaded_by_fkey FOREIGN KEY (downloaded_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.storage_egress_logs ADD CONSTRAINT storage_egress_logs_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
ALTER TABLE public.vendors ADD CONSTRAINT vendors_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

-- ---- 4.5 Explicit indexes ----
-- Normalisation N5: the export emits 60 index statements (43 plain + 17 unique), but 13 of
--       the 17 unique ones ARE the physical indexes of the UNIQUE constraints in 4.2
--       (identical names). Re-creating them would abort with "relation already exists", so
--       they are skipped here and come from the constraint instead. Net: 47 statements.
CREATE INDEX idx_adc_product_by_date ON public.analytics_download_clicks USING btree (click_date, product_slug);
CREATE INDEX idx_analytics_pv_product_by_date ON public.analytics_page_views USING btree (view_date, product_slug) WHERE (product_slug IS NOT NULL);
CREATE INDEX idx_analytics_pv_view_date ON public.analytics_page_views USING btree (view_date);
CREATE INDEX idx_analytics_visitors_first_seen ON public.analytics_visitors USING btree (first_seen_at);
CREATE INDEX idx_categories_slug ON public.categories USING btree (slug);
CREATE INDEX idx_activations_license ON public.license_activations USING btree (license_id);
CREATE INDEX idx_activations_machine ON public.license_activations USING btree (machine_fingerprint);
CREATE INDEX idx_licenses_customer ON public.licenses USING btree (customer_id);
CREATE INDEX idx_licenses_hash ON public.licenses USING btree (license_key_hash);
CREATE INDEX idx_licenses_product ON public.licenses USING btree (product_id);
CREATE INDEX idx_licenses_status ON public.licenses USING btree (status);
CREATE INDEX idx_payment_submissions_order ON public.manual_payment_submissions USING btree (order_id);
CREATE INDEX idx_payment_submissions_status ON public.manual_payment_submissions USING btree (status);
CREATE UNIQUE INDEX uq_active_payment_channel_trx ON public.manual_payment_submissions USING btree (payment_channel, upper(TRIM(BOTH FROM transaction_ref))) WHERE (status = ANY (ARRAY['submitted'::text, 'verified'::text]));
CREATE INDEX idx_membership_payments_status ON public.membership_payments USING btree (status);
CREATE INDEX idx_membership_payments_user ON public.membership_payments USING btree (user_id);
CREATE INDEX idx_membership_payments_vendor ON public.membership_payments USING btree (vendor_id);
CREATE UNIQUE INDEX uq_membership_payments_active_vendor_plan ON public.membership_payments USING btree (vendor_id, plan) WHERE (status = ANY (ARRAY['pending'::text, 'paid_pending_review'::text]));
CREATE UNIQUE INDEX uq_membership_payments_gateway_txn ON public.membership_payments USING btree (gateway_txn_id) WHERE (gateway_txn_id IS NOT NULL);
CREATE INDEX idx_order_items_order ON public.order_items USING btree (order_id);
CREATE INDEX idx_order_items_product ON public.order_items USING btree (product_id);
CREATE INDEX idx_order_items_vendor ON public.order_items USING btree (vendor_id);
CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_id);
CREATE INDEX idx_orders_number ON public.orders USING btree (order_number);
CREATE INDEX idx_orders_status ON public.orders USING btree (status);
CREATE INDEX idx_download_sources_priority ON public.product_download_sources USING btree (product_id, priority);
CREATE INDEX idx_download_sources_product ON public.product_download_sources USING btree (product_id);
CREATE INDEX idx_download_sources_provider ON public.product_download_sources USING btree (provider);
CREATE INDEX idx_download_sources_status ON public.product_download_sources USING btree (status);
CREATE UNIQUE INDEX uq_product_primary_download ON public.product_download_sources USING btree (product_id) WHERE (is_primary = true);
CREATE INDEX idx_products_category ON public.products USING btree (category_id);
CREATE INDEX idx_products_slug ON public.products USING btree (slug);
CREATE INDEX idx_products_status ON public.products USING btree (status);
CREATE INDEX idx_products_vendor ON public.products USING btree (vendor_id);
CREATE INDEX idx_profiles_role ON public.profiles USING btree (role);
CREATE INDEX idx_seller_withdrawals_status_created ON public.seller_withdrawals USING btree (status, created_at DESC);
CREATE INDEX idx_seller_withdrawals_vendor_status ON public.seller_withdrawals USING btree (vendor_id, status);
CREATE INDEX idx_software_releases_active ON public.software_releases USING btree (is_active);
CREATE INDEX idx_software_releases_product ON public.software_releases USING btree (product_id);
CREATE INDEX idx_egress_logs_bucket ON public.storage_egress_logs USING btree (bucket_name);
CREATE INDEX idx_egress_logs_downloaded_at ON public.storage_egress_logs USING btree (downloaded_at);
CREATE INDEX idx_egress_logs_product ON public.storage_egress_logs USING btree (product_id);
CREATE INDEX idx_egress_logs_source ON public.storage_egress_logs USING btree (download_source_id);
CREATE INDEX idx_vendors_membership_expiry ON public.vendors USING btree (membership_plan, membership_expires_at) WHERE (membership_expires_at IS NOT NULL);
CREATE INDEX idx_vendors_slug ON public.vendors USING btree (slug);
CREATE INDEX idx_vendors_status ON public.vendors USING btree (status);
CREATE INDEX idx_vendors_user_id ON public.vendors USING btree (user_id);
