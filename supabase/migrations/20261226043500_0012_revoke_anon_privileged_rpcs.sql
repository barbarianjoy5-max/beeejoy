-- 0012_revoke_anon_privileged_rpcs — RECOVERED, not regenerated.
--
-- Source of truth: live migration ledger on Supabase project gjdlhtbfbygbbdekufoy,
-- supabase_migrations.schema_migrations, version = 20261226043500,
-- name = 0012_revoke_anon_privileged_rpcs, `statements` (1 element, 464
-- characters). Reproduced as committed; only this provenance header was added.
--
-- Why the file was missing: applied directly to the target, never committed.
-- See supabase/migrations/RECOVERED-MIGRATIONS.md.
--
-- Relationship to 0009 SECTION 9.4: 9.4 revokes FROM PUBLIC for 11 other
-- functions (guards, download-source resolvers, analytics, egress logger). This
-- file narrows the five *privileged business* RPCs for the anonymous role only;
-- 0013 (version 20261226043512, twelve seconds later) then widens the same five
-- to PUBLIC. Both steps are kept because both are in the live history.
--
-- Live-catalog verification performed before committing: `anon` holds no
-- EXECUTE on any of these five, while `authenticated` does — so the revoke is
-- real and the signed-in path is intact. The app calls all five only from
-- server routes behind getAuthenticatedAdmin / getAuthenticatedUser, never as
-- anon, so no call site depends on what is revoked here.
--
-- DO NOT RE-RUN AGAINST PRODUCTION (ledger version already present).

REVOKE EXECUTE ON FUNCTION public.admin_update_seller_withdrawal(uuid, text, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.approve_membership_payment(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.reject_membership_payment(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.verify_manual_payment(uuid, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.request_seller_withdrawal(uuid, numeric, text, text, jsonb) FROM anon;
