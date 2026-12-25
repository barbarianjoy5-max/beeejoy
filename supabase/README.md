# Supabase Migration (BEESOFT)

This directory is the controlled migration workspace for moving the BEESOFT backend from InsForge to Supabase.

## Target project

- Supabase project: `beeejoy`
- Project ref: `gjdlhtbfbygbbdekufoy`
- Region: `ap-northeast-1` (Tokyo)
- Database: PostgreSQL 17
- Plan: Free

## Safety rules

- This branch is isolated from `master` and `up4ever-staging`.
- Never apply migrations to the Supabase project until the SQL has been reviewed and the user explicitly approves database execution.
- Never change Vercel Production environment variables, deploy, or switch production traffic as part of preparation.
- Keep InsForge available as the source of truth until the cutover is explicitly approved and verified.
- Do not commit credentials, service-role keys, database passwords, auth exports, password hashes, or private user data.
- Do not assume old InsForge migrations describe the complete live schema. Reconcile against a fresh live schema export first.

## Inventory known at branch creation

- The repository migration directory on `up4ever-staging` contains four SQL files:
  - `20261016091958_initial-schema.sql`
  - `20261106120000_create-website-analytics.sql`
  - `20261209173000_download-sources.sql`
  - `20261211000000_fix-download-sources-primary-index.sql`
- The initial schema includes InsForge-specific assumptions, including references to `auth.users` and auth metadata fields. These must be checked against Supabase Auth before execution.
- A previous local inventory reported additional live objects not represented by these four tracked migrations. Reconcile those objects before designing the baseline.
- The application currently declares `@insforge/sdk` in `apps/web/package.json`.
- A separate local download-click analytics migration was previously reported, but it is not present in the GitHub migration directory at branch creation. Confirm whether it is still required and recover the exact reviewed SQL before including it.

## Required migration phases

1. Capture and reconcile a fresh InsForge schema-only export, migration history, roles, grants, RLS policies, functions, triggers, extensions, storage buckets, and object metadata.
2. Design a Supabase-native baseline. Review Auth user/profile creation, OAuth identity handling, RLS, security-definer functions, grants, views, and storage policies.
3. Apply schema only to a disposable/local Supabase environment first. Do not apply to the hosted target until separately approved.
4. Prepare a data migration that preserves UUIDs and foreign-key relationships. Validate row counts and representative records before and after import.
5. Migrate Storage objects and verify object paths, access policies, and signed URL behavior.
6. Replace InsForge SDK usage with Supabase clients in the Next.js app. Keep server-only credentials server-side; use the publishable/anon key only where intended.
7. Run tests and local/Preview end-to-end checks for public pages, sign-in, seller/admin access, product CRUD, downloads, payment review, memberships, analytics, and storage.
8. Prepare a rollback plan and only perform production cutover after explicit user approval.

## Current status

- [x] Isolated GitHub branch created from `up4ever-staging`.
- [ ] Live InsForge schema export reconciled.
- [ ] Supabase-native schema and RLS reviewed.
- [ ] Local/temporary schema validation completed.
- [ ] Data and Storage migration validated.
- [ ] Application SDK migration completed.
- [ ] Local and Preview tests passed.
- [ ] Production cutover approved and completed.

## Next action

Obtain a fresh, secret-free InsForge schema export and metadata inventory. Do not include user passwords, password hashes, tokens, or secret values in the export shared for review.
