// Supabase browser client with a small compatibility surface for the existing app.
// Legacy export name retained temporarily so existing imports remain stable. No service-role credential is ever imported into this module.
"use client";

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn("Supabase public credentials are not configured.");
}

const client = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseKey || "placeholder-publishable-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

const auth: any = client.auth;

// Keep the original Supabase SDK method before adding the legacy compatibility
// wrapper below. Calling client.auth.signInWithOAuth from that wrapper would
// otherwise call the wrapper itself recursively.
const supabaseSignInWithOAuth = client.auth.signInWithOAuth.bind(client.auth);

auth.getCurrentUser = async () => {
  const { data, error } = await client.auth.getUser();
  return { data: { user: data.user }, error };
};

auth.signUp = async ({ email, password, name }: { email: string; password: string; name?: string }) => {
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { full_name: name || null, name: name || null } },
  });
  // The former UI treated a returned user as an authenticated session. Supabase
  // may return a user before email confirmation, so expose it only with a session.
  return {
    data: {
      user: data.session ? data.user : null,
      accessToken: data.session?.access_token,
    },
    error,
  };
};

auth.verifyEmail = async ({ email, otp }: { email: string; otp: string }) => {
  const { data, error } = await client.auth.verifyOtp({ email, token: otp, type: "email" });
  return { data: { user: data.user, accessToken: data.session?.access_token }, error };
};

auth.resendVerificationEmail = async ({ email }: { email: string }) => {
  const { data, error } = await client.auth.resend({ type: "signup", email });
  return { data, error };
};

auth.sendResetPasswordEmail = async ({
  email,
  redirectTo,
}: {
  email: string;
  redirectTo?: string;
}) => {
  const { data, error } = await client.auth.resetPasswordForEmail(
    email,
    redirectTo ? { redirectTo } : undefined
  );
  return { data, error };
};

auth.exchangeResetPasswordToken = async ({ email, code }: { email: string; code: string }) => {
  const { data, error } = await client.auth.verifyOtp({ email, token: code, type: "recovery" });
  return { data: { token: data.session?.access_token || null }, error };
};

auth.resetPassword = async ({ newPassword }: { newPassword: string }) => {
  const { error } = await client.auth.updateUser({ password: newPassword });
  return { error };
};

auth.signInWithOAuth = async (
  provider: "google",
  options?: { redirectTo?: string }
) => {
  const { error } = await supabaseSignInWithOAuth({
    provider,
    ...(options?.redirectTo
      ? { options: { redirectTo: options.redirectTo } }
      : {}),
  });
  return { error };
};

auth.refreshSession = async () => {
  const { data, error } = await client.auth.refreshSession();
  return { data: { ...data, accessToken: data.session?.access_token }, error };
};

const compatibleClient = Object.assign(client, {
  database: client,
  getHttpClient: () => ({
    getValidAccessToken: async () => {
      const { data } = await client.auth.getSession();
      return data.session?.access_token || null;
    },
  }),
});

export const insforge: any = compatibleClient;
