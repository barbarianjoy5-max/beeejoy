// ==============================================================================
// BEESOFT Approved Download Hosts (server-only)
//
// Admin-managed allowlist of external download hosts, persisted in the existing
// `site_settings` key/value table (the same configuration architecture used for
// branding, hero media and homepage settings). No schema change is required.
//
// The effective allowlist is:
//   provider catalog hosts + shared public hosts + EXTERNAL_DOWNLOAD_ALLOWED_HOSTS
//   + admin-approved hosts from site_settings["download_approved_hosts"]
// ==============================================================================

import "server-only";

import {
  collectDefaultApprovedHosts,
  normalizeApprovedHostList,
} from "@/lib/download/url-validation";
import { getConfiguredExternalHosts } from "@/lib/external-download";

export const APPROVED_HOSTS_SETTING_KEY = "download_approved_hosts";

/** How long an allowlist read is reused before hitting the database again. */
const CACHE_TTL_MS = 60_000;

interface CacheEntry {
  hosts: string[];
  expiresAt: number;
}

let cache: CacheEntry | null = null;

export interface ApprovedHostsSnapshot {
  /** Admin-managed hosts only (what the admin panel edits). */
  hosts: string[];
  updated_at: string | null;
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function invalidateApprovedHostsCache(): void {
  cache = null;
}

/** Reads the admin-managed hosts straight from `site_settings`. */
export async function loadAdminApprovedHosts(adminDb: any): Promise<ApprovedHostsSnapshot> {
  const { data, error } = await adminDb.database
    .from("site_settings")
    .select("value, updated_at")
    .eq("key", APPROVED_HOSTS_SETTING_KEY)
    .maybeSingle();

  if (error) {
    console.warn("Approved download hosts read warning:", error.message);
    return { hosts: [], updated_at: null };
  }

  const value = data?.value;
  const rawHosts = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as any).hosts)
      ? (value as any).hosts
      : [];

  return {
    hosts: normalizeApprovedHostList(rawHosts),
    updated_at: typeof data?.updated_at === "string" ? data.updated_at : null,
  };
}

/**
 * Full approved-host list for validation. Cached for a minute so a busy
 * download route does not query site_settings on every request.
 */
export async function getApprovedExternalHosts(adminDb: any): Promise<string[]> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.hosts;

  let adminHosts: string[] = [];
  try {
    adminHosts = (await loadAdminApprovedHosts(adminDb)).hosts;
  } catch (err) {
    console.warn("Failed to load admin-approved download hosts:", err);
  }

  const hosts = unique([
    ...collectDefaultApprovedHosts(),
    ...getConfiguredExternalHosts(),
    ...adminHosts,
  ]);
  cache = { hosts, expiresAt: now + CACHE_TTL_MS };
  return hosts;
}

/** Replaces the admin-managed host list. Returns the normalised hosts. */
export async function saveAdminApprovedHosts(adminDb: any, hosts: unknown): Promise<string[]> {
  const normalised = normalizeApprovedHostList(hosts);

  const { error } = await adminDb.database.from("site_settings").upsert(
    [
      {
        key: APPROVED_HOSTS_SETTING_KEY,
        value: { hosts: normalised, updated_at: new Date().toISOString() },
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: "key" }
  );

  if (error) {
    throw new Error(`Failed to save approved download hosts: ${error.message}`);
  }

  invalidateApprovedHostsCache();
  return normalised;
}
