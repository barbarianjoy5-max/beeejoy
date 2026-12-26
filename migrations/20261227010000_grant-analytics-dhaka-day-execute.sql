-- The admin analytics report invokes this helper while reading generated day buckets.
-- Keep the helper executable for signed-in users; analytics_report() still enforces
-- the single-admin UUID + profiles.role check before returning any report data.
GRANT EXECUTE ON FUNCTION public.analytics_dhaka_day(timestamptz) TO authenticated;
