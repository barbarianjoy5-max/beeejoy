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

-- FILE 0005 - Application functions (17 of the 21; 1 is in 0002, 2 are in 0003 SECTION 3.2, and 1
-- is deferred to ../deferred/9001_deferred_auth_trigger.sql. Paths updated in Phase 3.2 (F-1).
-- Source: 08-functions-app.json -> .def, verbatim, except the one function marked
-- REDESIGNED below. 16 of these are SECURITY DEFINER with a pinned search_path.
-- None reference storage.*, http., net., dblink, project_admin or auth.users
-- (verified grep over 26-app-functions.sql), so they are platform-neutral.

-- ---- activate_license_machine(p_license_key_hash text, p_product_slug text, p_machine_fingerprint text, p_device_name text DEFAULT 'Unknown device'::text, p_os_info text DEFAULT 'Unknown OS'::text, p_host_app_version text DEFAULT 'Illustrator'::text) -> jsonb  [SECURITY DEFINER] ----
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

-- ---- admin_update_seller_withdrawal(p_withdrawal_id uuid, p_new_status text, p_rejection_reason text DEFAULT NULL::text, p_transaction_reference text DEFAULT NULL::text, p_notes text DEFAULT NULL::text) -> seller_withdrawals  [SECURITY DEFINER] ----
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

-- ---- analytics_report(p_from date, p_to date) -> jsonb  [INVOKER] ----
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

-- ---- approve_membership_payment(p_payment_id uuid, p_admin_notes text DEFAULT NULL::text) -> jsonb  [SECURITY DEFINER] ----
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

-- ---- enforce_order_item_guard() -> trigger  [SECURITY DEFINER] ----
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

-- ---- enforce_order_update_guard() -> trigger  [SECURITY DEFINER] ----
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

-- ---- enforce_profile_update_guard (REDESIGNED - blueprint section 5.3) ----
-- The LIVE InsForge body differs from the tracked migration text and ends 8 lines of
-- logic with "IF auth.uid() IS NULL THEN ... RETURN NEW", i.e. it treats any caller with
-- no user id as a trusted SQL Editor session. That is fail-open in two cases that only
-- exist or only matter after this migration:
--   * a service_role REST request (auth.uid() is NULL, no user JWT)
--   * an anon/authenticated request whose token carries no usable sub claim
-- The redesign below keeps every verified invariant - the admin UUID is unchanged, the
-- sole-admin rule is unchanged, identity fields stay immutable, no second admin can be
-- created, and non-admins are pinned to OLD.role - while classifying the execution
-- context explicitly instead of inferring it from a NULL user id.
CREATE OR REPLACE FUNCTION public.enforce_profile_update_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_claims   jsonb;
  v_jwt_role text;
  v_uid      uuid;
  v_admin    constant uuid := 'e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d'::uuid;
  v_direct   boolean;
BEGIN
  -- 0. Identity fields are immutable for everyone, always.
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Profile identity fields cannot be changed';
  END IF;

  -- Classify context explicitly. current_setting(..., true) returns NULL when unset.
  -- ASSUMPTION A1/A2/A3 - must be proven on the Supabase project
  -- (../deferred/9003_verify_auth_uid.sql, driven over HTTP with each key - NOT as the migration
  -- role) before this trigger is trusted. See UNRESOLVED-ITEMS.md U-4.
  v_claims   := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_jwt_role := coalesce(v_claims ->> 'role',
                         nullif(current_setting('request.jwt.claim.role', true), ''));
  v_uid      := auth.uid();
  v_direct   := (v_claims IS NULL) AND (v_jwt_role IS NULL);

  -- 1. FAIL CLOSED: a REST request from a client role with no verified user id is a
  --    malformed or unverifiable token, never a maintenance session. This is the
  --    requirement that the live function does not satisfy.
  IF v_jwt_role IN ('anon', 'authenticated') AND v_uid IS NULL THEN
    RAISE EXCEPTION 'Rejected profile update: request role % carries no verified user id', v_jwt_role;
  END IF;

  -- 2. service_role may write application data, but it is NOT a maintenance session:
  --    it may not change roles and may not touch the admin profile.
  IF v_jwt_role = 'service_role' THEN
    IF OLD.id = v_admin THEN
      RAISE EXCEPTION 'The admin profile cannot be modified via service_role';
    END IF;
    NEW.role := OLD.role;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- 3. The sole-admin row.
  IF OLD.id = v_admin THEN
    IF NOT v_direct AND v_uid IS DISTINCT FROM v_admin THEN
      RAISE EXCEPTION 'Unauthorized attempt to modify the Admin account';
    END IF;
    IF v_direct AND (
         NEW.full_name  IS DISTINCT FROM OLD.full_name OR
         NEW.avatar_url IS DISTINCT FROM OLD.avatar_url OR
         NEW.phone      IS DISTINCT FROM OLD.phone) THEN
      RAISE EXCEPTION 'Admin personal fields cannot be modified in a database session';
    END IF;
    NEW.role := 'admin';
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- 4. No second admin may be created. Reaching here means OLD.id <> v_admin, so even a
  --    direct session is refused; the live function allowed it.
  IF NEW.role = 'admin' AND OLD.role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Additional admin accounts cannot be created';
  END IF;

  -- 5. No self role escalation.
  IF v_uid IS NOT NULL AND v_uid = OLD.id AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'You cannot change your own role';
    END IF;
  END IF;

  -- 6. Defence in depth: a non-admin can never write a role it does not already hold,
  --    independent of what RLS or a future policy might allow.
  IF NOT public.is_admin() THEN
    NEW.role := OLD.role;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

-- ---- enforce_single_primary_download() -> trigger  [SECURITY DEFINER] ----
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

-- ---- enforce_vendor_update_guard() -> trigger  [SECURITY DEFINER] ----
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

-- ---- get_product_download_sources_admin(p_product_id uuid) -> TABLE(id uuid, provider download_provider, display_name text, priority integer, is_primary boolean, status download_source_status, config jsonb, direct_download_url text, file_name text, file_size_bytes bigint, checksum_sha256 text)  [SECURITY DEFINER] ----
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

-- ---- get_product_download_sources_public(p_product_id uuid) -> TABLE(id uuid, provider download_provider, display_name text, priority integer, is_primary boolean, status download_source_status, direct_download_url text, file_name text, file_size_bytes bigint, checksum_sha256 text)  [SECURITY DEFINER] ----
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

-- ---- log_storage_egress(p_bucket_name text, p_object_path text, p_bytes_transferred bigint, p_product_id uuid DEFAULT NULL::uuid, p_download_source_id uuid DEFAULT NULL::uuid, p_downloaded_by uuid DEFAULT NULL::uuid, p_user_agent text DEFAULT NULL::text, p_referrer text DEFAULT NULL::text) -> void  [SECURITY DEFINER] ----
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

-- ---- recalculate_order_total() -> trigger  [SECURITY DEFINER] ----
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

-- ---- reject_membership_payment(p_payment_id uuid, p_admin_notes text DEFAULT NULL::text) -> jsonb  [SECURITY DEFINER] ----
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

-- ---- request_seller_withdrawal(p_vendor_id uuid, p_amount_bdt numeric, p_payment_method text, p_account_number text, p_account_details jsonb DEFAULT '{}'::jsonb) -> seller_withdrawals  [SECURITY DEFINER] ----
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

-- ---- validate_order_item_data() -> trigger  [SECURITY DEFINER] ----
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

-- ---- verify_manual_payment(p_submission_id uuid, p_decision text, p_admin_notes text DEFAULT NULL::text) -> jsonb  [SECURITY DEFINER] ----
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
    v_raw_key := 'BEEE-' || upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' ||
                            upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' ||
                            upper(encode(extensions.gen_random_bytes(2), 'hex')) || '-' ||
                            upper(encode(extensions.gen_random_bytes(2), 'hex'));
    v_key_hash := encode(extensions.digest(v_raw_key, 'sha256'), 'hex');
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

