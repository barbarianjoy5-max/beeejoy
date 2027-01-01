-- 0013_revoke_public_privileged_rpcs — RECOVERED, not regenerated.
--
-- Source of truth: live migration ledger on Supabase project gjdlhtbfbygbbdekufoy,
-- supabase_migrations.schema_migrations, version = 20261226043512,
-- name = 0013_revoke_public_privileged_rpcs, `statements` (1 element, 504
-- characters). Reproduced as committed; only this provenance header was added.
--
-- Why the file was missing: applied directly to the target, never committed.
-- See supabase/migrations/RECOVERED-MIGRATIONS.md.
--
-- What changes relative to 0012: the same five functions are revoked FROM
-- PUBLIC as well, so the grant is removed for every role that inherited it
-- implicitly (including service_role's implicit PUBLIC membership is *not*
-- relevant — service_role holds explicit privileges through 0009 SECTION 9.6 /
-- the platform defaults, and PUBLIC-only grantees lose access).
--
-- Live-catalog verification performed before committing: exactly 16 public
-- functions carry no PUBLIC EXECUTE — the 11 listed in 0009 SECTION 9.4 plus
-- precisely the 5 in this file. 123 of the 139 public functions still do, which
-- matches U-9's residual exposure note and is unchanged by this file.
--
-- DO NOT RE-RUN AGAINST PRODUCTION (ledger version already present).

REVOKE EXECUTE ON FUNCTION public.admin_update_seller_withdrawal(uuid, text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.approve_membership_payment(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reject_membership_payment(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.verify_manual_payment(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.request_seller_withdrawal(uuid, numeric, text, text, jsonb) FROM PUBLIC, anon;
