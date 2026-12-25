-- Database Export
-- Generated on: 2026-12-25T11:05:56.406Z
-- Format: SQL
-- Include Data: false
-- Row Limit: 1000 rows per table

-- Table: site_settings
CREATE TABLE IF NOT EXISTS site_settings (key text NOT NULL, value jsonb NOT NULL DEFAULT '{}'::jsonb, updated_at timestamptz NOT NULL DEFAULT now());

-- RLS enabled for table: site_settings
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- RLS policies for table: site_settings
CREATE POLICY "Allow admin full access on site_settings" ON site_settings FOR ALL TO public USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "Allow public read on homepage animation setting" ON site_settings FOR SELECT TO public USING ((key = 'homepage_hero_animation'::text));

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


