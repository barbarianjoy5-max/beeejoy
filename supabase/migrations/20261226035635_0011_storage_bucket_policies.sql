-- 0011_storage_bucket_policies — RECOVERED, not regenerated.
--
-- Source of truth: live migration ledger on Supabase project gjdlhtbfbygbbdekufoy,
-- supabase_migrations.schema_migrations, version = 20261226035635,
-- name = 0011_storage_bucket_policies, `statements` (1 element, 911 characters).
-- The SQL below is that element reproduced as committed, including its original
-- comment lines; only this provenance header was added.
--
-- Why the file was missing: applied directly to the target, never committed.
-- See supabase/migrations/RECOVERED-MIGRATIONS.md.
--
-- Cross-check performed before committing: the same three policies were read
-- independently out of pg_policies (policyname / permissive / cmd / roles / qual
-- / with_check) and match this text. PG17 has no pg_get_policy(), so the
-- reconstruction was done from those columns; the ledger text is authoritative.
--
-- Scope note: these are policies on the platform-managed storage.objects table,
-- which 0008 does not (and must not) touch — storage.objects is created by
-- Supabase itself. U-14 recorded that bucket-level policy internals were never
-- exported from the source platform; this file is that missing piece.
--
-- DO NOT RE-RUN AGAINST PRODUCTION (ledger version already present, so
-- `supabase db push` skips it). Kept for fresh-replay fidelity.

-- Public assets are publicly readable through the public bucket setting.
-- Direct authenticated uploads are limited to the caller's own top-level folder.
CREATE POLICY "public_assets_insert_own_folder" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'public-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "public_assets_update_own_folder" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'public-assets' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'public-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "public_assets_delete_own_folder" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'public-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
-- software-packages stays private; privileged server-side service-role uploads/downloads bypass RLS.
