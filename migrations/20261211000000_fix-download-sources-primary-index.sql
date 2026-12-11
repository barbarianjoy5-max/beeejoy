-- ==============================================================================
-- Fix uq_product_primary_download so products can have multiple backup sources
-- (is_primary = false) while enforcing at most one primary source (is_primary = true).
-- ==============================================================================

ALTER TABLE public.product_download_sources
    DROP CONSTRAINT IF EXISTS uq_product_primary_download;

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_primary_download
    ON public.product_download_sources (product_id)
    WHERE (is_primary = true);

