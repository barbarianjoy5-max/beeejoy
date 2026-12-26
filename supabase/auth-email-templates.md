# Supabase Auth email templates

The existing BEEEJOY Auth modal uses six-digit email codes for signup verification and password recovery. Supabase's default hosted templates send links, so configure the templates below before testing those two flows.

Open **Supabase Dashboard → Authentication → Email Templates**.

## Confirm signup

**Subject**
`Your BEESOFT verification code`

**Body**
```html
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#18181b">
  <h2>Confirm your BEESOFT account</h2>
  <p>Enter this six-digit code in the BEESOFT sign-up window to verify your email address.</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px">{{ .Token }}</p>
  <p>This code expires according to your Supabase email OTP expiry setting. If you did not create this account, ignore this email.</p>
</div>
```

## Reset password

**Subject**
`Your BEESOFT password reset code`

**Body**
```html
<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#18181b">
  <h2>Set or reset your BEESOFT password</h2>
  <p>Enter this six-digit code in the BEESOFT password reset window, then choose a new password.</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px">{{ .Token }}</p>
  <p>If you did not request a password reset, ignore this email. Your password will not change.</p>
</div>
```

Use `{{ .Token }}`, not `{{ .ConfirmationURL }}`, because the app verifies the code with Supabase `verifyOtp`. Signup verification uses type `email`; password recovery uses type `recovery`.

## Redirect URL allow-list

For Google OAuth and any future redirect-based Auth flow, add these URLs under **Authentication → URL Configuration → Redirect URLs**:

- `https://beesoft.site/**`
- `https://www.beesoft.site/**`
- `https://beeejoy-git-supabase-migration-beesoft.vercel.app/**`
- `http://localhost:3000/**`

Keep the Site URL set to the production canonical domain chosen for launch. The email OTP flows above do not depend on a redirect URL.

## Important

- Keep email confirmation enabled for new signups.
- Configure a reliable SMTP provider before production. Supabase's default email sender is rate-limited and intended for testing.
- Migrated accounts are created with confirmed emails but no passwords because InsForge password hashes were not exported. Those users must choose **Forgot / Set Password?** and use the recovery code to establish a Supabase password.
