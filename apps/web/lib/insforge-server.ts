// Server-only Supabase clients. Privileged credentials never leave this module.
import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type CompatibleClient = SupabaseClient & { database: SupabaseClient };

function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
  return url;
}

function getPublicKey(): string {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error("A Supabase anon/publishable key is not configured.");
  return key;
}

export function getAdminClient(): CompatibleClient {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured; privileged operation refused.");
  }

  const client = createClient(getSupabaseUrl(), serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) as CompatibleClient;
  client.database = client;
  return client;
}

export function getServerClient(): CompatibleClient {
  return getAdminClient();
}

export function getUserClient(token: string): CompatibleClient {
  if (!token || token === "undefined" || token === "null") {
    throw new Error("A valid Supabase access token is required.");
  }

  const client = createClient(getSupabaseUrl(), getPublicKey(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) as CompatibleClient;
  client.database = client;

  const auth = client.auth as typeof client.auth & { getCurrentUser?: () => Promise<any> };
  auth.getCurrentUser = async () => {
    const { data, error } = await client.auth.getUser(token);
    return { data: { user: data.user }, error };
  };

  return client;
}

export const SINGLE_ADMIN_UUID = "e2f6c2a3-a0e4-46bf-a13f-5b6d088f839d";

export async function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token || token === "undefined" || token === "null") return null;

  try {
    const userClient = getUserClient(token);
    const { data, error } = await userClient.auth.getCurrentUser!();
    if (error || !data?.user) return null;
    return { user: data.user, token };
  } catch {
    return null;
  }
}

export async function getAuthenticatedAdmin(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth || auth.user.id !== SINGLE_ADMIN_UUID) return null;

  const adminDb = getAdminClient();
  const { data: profile, error } = await adminDb
    .from("profiles")
    .select("role")
    .eq("id", SINGLE_ADMIN_UUID)
    .maybeSingle();

  if (error || profile?.role !== "admin") return null;
  return { user: auth.user, token: auth.token, adminDb };
}

export async function getAuthenticatedSeller(req: Request) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) return null;

  const adminDb = getAdminClient();
  const { data: vendor, error } = await adminDb
    .from("vendors")
    .select("*")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error || !vendor || vendor.status !== "active") return null;
  return { user: auth.user, vendor, token: auth.token, adminDb };
}
