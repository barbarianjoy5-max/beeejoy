-- Keep fresh Supabase rebuilds aligned with the live production enum.
-- Production received this label directly during the InsForge migration;
-- this tracked migration makes the change reproducible on a clean database.
ALTER TYPE public.download_provider
  ADD VALUE IF NOT EXISTS 'supabase_storage';
