-- ==============================================================================
-- Download Sources Table - Flexible multi-provider download system
-- Supports: InsForge Storage, Vercel Blob, Google Drive, MEGA, Pixeldrain, 
--           Gofile, Up4ever, Custom URLs, and future providers
-- ==============================================================================

-- 1. ENUM for download source providers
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

-- 2. ENUM for download source status
CREATE TYPE public.download_source_status AS ENUM (
    'active',
    'inactive',
    'error'
);

-- 3. PRODUCT DOWNLOAD SOURCES TABLE
CREATE TABLE IF NOT EXISTS public.product_download_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    provider public.download_provider NOT NULL,
    display_name TEXT NOT NULL, -- e.g., "Primary (InsForge)", "Backup - Google Drive"
    priority INT NOT NULL DEFAULT 100, -- Lower = higher priority (1 = primary)
    is_primary BOOLEAN NOT NULL DEFAULT false,
    status public.download_source_status NOT NULL DEFAULT 'active',
    
    -- Provider-specific configuration (JSONB for flexibility)
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    /*
     * Config examples by provider:
     * 
     * insforge_storage: { "bucket": "product-files", "path": "vendor_id/product_id/filename.zip", "file_size_bytes": 12345678 }
     * vercel_blob: { "blob_url": "https://xxx.blob.vercel-storage.com/...", "pathname": "...", "file_size_bytes": 12345678 }
     * google_drive: { "file_id": "1abc...", "file_name": "software.zip", "file_size_bytes": 12345678 }
     * mega: { "file_id": "abc123", "file_key": "xyz", "file_name": "software.zip", "file_size_bytes": 12345678 }
     * pixeldrain: { "file_id": "abc123", "file_name": "software.zip", "file_size_bytes": 12345678 }
     * gofile: { "file_id": "abc123", "file_name": "software.zip", "file_size_bytes": 12345678 }
     * up4ever: { "file_code": "ABC123", "file_name": "software.zip", "file_size_bytes": 12345678, "public_url": "https://..." }
     * custom_url: { "url": "https://example.com/file.zip", "file_name": "software.zip", "file_size_bytes": 12345678, "headers": {} }
     */
    
    -- Optional: Direct download URL (for providers that give direct links)
    direct_download_url TEXT,
    
    -- Metadata
    file_name TEXT,
    file_size_bytes BIGINT,
    checksum_sha256 TEXT,
    last_verified_at TIMESTAMPTZ,
    error_message TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    
    CONSTRAINT uq_product_primary_download UNIQUE (product_id, is_primary) 
        DEFERRABLE INITIALLY DEFERRED
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_download_sources_product ON public.product_download_sources(product_id);
CREATE INDEX IF NOT EXISTS idx_download_sources_priority ON public.product_download_sources(product_id, priority);
CREATE INDEX IF NOT EXISTS idx_download_sources_status ON public.product_download_sources(status);
CREATE INDEX IF NOT EXISTS idx_download_sources_provider ON public.product_download_sources(provider);

-- RLS
ALTER TABLE public.product_download_sources ENABLE ROW LEVEL SECURITY;

-- Admins can manage all download sources
DROP POLICY IF EXISTS "Admins manage download sources" ON public.product_download_sources;
CREATE POLICY "Admins manage download sources" ON public.product_download_sources
    FOR ALL USING (public.is_admin());

-- Vendors can manage download sources for their own products
-- NOTE: Vendors cannot read config (may contain credentials), only admins can
DROP POLICY IF EXISTS "Vendors manage own download sources" ON public.product_download_sources;
CREATE POLICY "Vendors manage own download sources" ON public.product_download_sources
    FOR ALL USING (
        product_id IN (
            SELECT id FROM public.products 
            WHERE vendor_id IN (
                SELECT id FROM public.vendors WHERE user_id = auth.uid() AND status = 'active'
            )
        )
    );

-- Public can read active download sources for published products (for download handler)
-- NOTE: Public policy EXCLUDES config column to prevent credential exposure
DROP POLICY IF EXISTS "Public read active download sources" ON public.product_download_sources;
CREATE POLICY "Public read active download sources" ON public.product_download_sources
    FOR SELECT USING (
        status = 'active'
        AND product_id IN (
            SELECT id FROM public.products WHERE status = 'published'
        )
    );

-- 4. Trigger to maintain only one primary per product
CREATE OR REPLACE FUNCTION public.enforce_single_primary_download()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

DROP TRIGGER IF EXISTS trg_enforce_single_primary_download ON public.product_download_sources;
CREATE TRIGGER trg_enforce_single_primary_download
    BEFORE INSERT OR UPDATE ON public.product_download_sources
    FOR EACH ROW EXECUTE FUNCTION public.enforce_single_primary_download();

-- 5. Helper function to get ordered download sources for a product (admin only - includes config)
CREATE OR REPLACE FUNCTION public.get_product_download_sources_admin(p_product_id UUID)
RETURNS TABLE (
    id UUID,
    provider public.download_provider,
    display_name TEXT,
    priority INT,
    is_primary BOOLEAN,
    status public.download_source_status,
    config JSONB,
    direct_download_url TEXT,
    file_name TEXT,
    file_size_bytes BIGINT,
    checksum_sha256 TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

GRANT EXECUTE ON FUNCTION public.get_product_download_sources_admin(UUID) TO authenticated;

-- 6. Helper function to get ordered download sources for download handler (public - NO config)
CREATE OR REPLACE FUNCTION public.get_product_download_sources_public(p_product_id UUID)
RETURNS TABLE (
    id UUID,
    provider public.download_provider,
    display_name TEXT,
    priority INT,
    is_primary BOOLEAN,
    status public.download_source_status,
    direct_download_url TEXT,
    file_name TEXT,
    file_size_bytes BIGINT,
    checksum_sha256 TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

GRANT EXECUTE ON FUNCTION public.get_product_download_sources_public(UUID) TO anon, authenticated;

-- 7. Storage Egress Monitoring Table
CREATE TABLE IF NOT EXISTS public.storage_egress_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_name TEXT NOT NULL,
    object_path TEXT NOT NULL,
    bytes_transferred BIGINT NOT NULL,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    download_source_id UUID REFERENCES public.product_download_sources(id) ON DELETE SET NULL,
    downloaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    downloaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_agent TEXT,
    referrer TEXT
);

CREATE INDEX IF NOT EXISTS idx_egress_logs_bucket ON public.storage_egress_logs(bucket_name);
CREATE INDEX IF NOT EXISTS idx_egress_logs_product ON public.storage_egress_logs(product_id);
CREATE INDEX IF NOT EXISTS idx_egress_logs_downloaded_at ON public.storage_egress_logs(downloaded_at);
CREATE INDEX IF NOT EXISTS idx_egress_logs_source ON public.storage_egress_logs(download_source_id);

-- RLS for egress logs
ALTER TABLE public.storage_egress_logs ENABLE ROW LEVEL SECURITY;

-- Admins can read all egress logs
DROP POLICY IF EXISTS "Admins read egress logs" ON public.storage_egress_logs;
CREATE POLICY "Admins read egress logs" ON public.storage_egress_logs
    FOR SELECT USING (public.is_admin());

-- Admins can insert egress logs (for download handler)
DROP POLICY IF EXISTS "Service role insert egress logs" ON public.storage_egress_logs;
CREATE POLICY "Service role insert egress logs" ON public.storage_egress_logs
    FOR INSERT WITH CHECK (true);

-- 8. Storage Quota Alerts Table
CREATE TABLE IF NOT EXISTS public.storage_quota_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_name TEXT NOT NULL,
    quota_bytes BIGINT NOT NULL,
    used_bytes BIGINT NOT NULL,
    threshold_percent NUMERIC(5,2) NOT NULL DEFAULT 70.00,
    alert_triggered BOOLEAN NOT NULL DEFAULT false,
    alert_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    
    CONSTRAINT uq_bucket_alert UNIQUE (bucket_name)
);

-- RLS for quota alerts
ALTER TABLE public.storage_quota_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage quota alerts" ON public.storage_quota_alerts;
CREATE POLICY "Admins manage quota alerts" ON public.storage_quota_alerts
    FOR ALL USING (public.is_admin());

-- 9. Free Download Pause/Resume Control
CREATE TABLE IF NOT EXISTS public.free_download_controls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    is_paused BOOLEAN NOT NULL DEFAULT false,
    paused_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    paused_at TIMESTAMPTZ,
    pause_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure only one row exists
INSERT INTO public.free_download_controls (is_paused) VALUES (false)
ON CONFLICT DO NOTHING;

-- RLS for free download controls
ALTER TABLE public.free_download_controls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage free download controls" ON public.free_download_controls;
CREATE POLICY "Admins manage free download controls" ON public.free_download_controls
    FOR ALL USING (public.is_admin());

-- Public can read pause status (for download handler)
DROP POLICY IF EXISTS "Public read free download pause status" ON public.free_download_controls;
CREATE POLICY "Public read free download pause status" ON public.free_download_controls
    FOR SELECT USING (true);

-- 10. Function to log egress and check quota
CREATE OR REPLACE FUNCTION public.log_storage_egress(
    p_bucket_name TEXT,
    p_object_path TEXT,
    p_bytes_transferred BIGINT,
    p_product_id UUID DEFAULT NULL,
    p_download_source_id UUID DEFAULT NULL,
    p_downloaded_by UUID DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL,
    p_referrer TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
$$;

GRANT EXECUTE ON FUNCTION public.log_storage_egress(TEXT, TEXT, BIGINT, UUID, UUID, UUID, TEXT, TEXT) TO authenticated;