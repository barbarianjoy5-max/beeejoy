// ==============================================================================
// BEESOFT External Download URL Validation (façade)
//
// Provider-neutral validation. Up4ever stays allowlisted so every existing
// product keeps working, but it is no longer the only accepted destination:
// approved hosts come from the provider catalog, a shared public-host list, the
// admin-managed `download_approved_hosts` site setting (loaded server-side) and
// the EXTERNAL_DOWNLOAD_ALLOWED_HOSTS environment variable.
//
// The actual rules live in `lib/download/url-validation.ts` so the seller form,
// the seller POST/PUT routes, the admin API and the resolver all share them.
// ==============================================================================

import type { DownloadProvider } from "@/lib/types";
import {
  PROVIDER_DEFAULT_HOSTS,
  UP4EVER_HOSTS,
  collectDefaultApprovedHosts,
  detectProviderForHost,
  hostMatches,
  isPrivateOrInternalHost,
  normalizeHostname,
  validateDownloadUrl,
  type DownloadUrlValidationResult,
} from "@/lib/download/url-validation";

export type { DownloadUrlErrorCode, DownloadUrlValidationResult } from "@/lib/download/url-validation";

/** Hosts that are always accepted for external download links (legacy). */
export const UP4EVER_ALLOWED_HOSTS = [...UP4EVER_HOSTS];

/** Hosts owned by a provider kind (exposed for admin help text). */
export function getProviderHosts(provider: string): string[] {
  return [...(PROVIDER_DEFAULT_HOSTS[provider] || [])];
}

/**
 * Extra hosts configured through the environment, e.g.
 * EXTERNAL_DOWNLOAD_ALLOWED_HOSTS="downloads.example.com,cdn.example.net"
 */
export function getConfiguredExternalHosts(): string[] {
  const raw = process.env.EXTERNAL_DOWNLOAD_ALLOWED_HOSTS;
  if (!raw) return [];
  return raw
    .split(",")
    .map((host) => normalizeHostname(host))
    .filter(Boolean);
}

/**
 * Approved hosts known without a database read: provider catalog + public
 * hosts + environment overrides. Server code should prefer
 * `getApprovedExternalHosts()` from `lib/download/approved-hosts`, which adds
 * the admin-managed hosts.
 */
export function getAllowedExternalHosts(): string[] {
  return [...new Set([...collectDefaultApprovedHosts(), ...getConfiguredExternalHosts()])];
}

function hostMatchesAllowed(hostname: string, allowed: string[]): boolean {
  return hostMatches(hostname, allowed);
}

/**
 * Accepts any https URL that points at something other than the bare origin.
 * Structural check only (no approval list): used for URLs whose host is decided
 * elsewhere, e.g. an admin-configured direct link.
 */
export function validateHttpsUrl(raw: string): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (!url.pathname || url.pathname === "/") return null;
  if (isPrivateOrInternalHost(normalizeHostname(url.hostname))) return null;
  return url.toString();
}

export function isAllowedExternalHost(url: URL, allowedHosts: string[] = getAllowedExternalHosts()): boolean {
  return hostMatchesAllowed(normalizeHostname(url.hostname), allowedHosts);
}

/**
 * Validates an external download URL and explains any rejection.
 * `allowedHosts` is the full approved list (defaults + env + admin hosts).
 */
export function validateExternalDownloadUrlDetailed(
  raw: string,
  allowedHosts?: string[]
): DownloadUrlValidationResult {
  return validateDownloadUrl(raw, {
    approvedHosts: allowedHosts && allowedHosts.length > 0 ? allowedHosts : getAllowedExternalHosts(),
  });
}

/**
 * Validates an external (non-InsForge) download URL against the allowlist.
 * Returns the normalised URL or null when it must be rejected.
 */
export function validateExternalDownloadUrl(
  raw: string,
  allowedHosts?: string[]
): string | null {
  return validateExternalDownloadUrlDetailed(raw, allowedHosts).url;
}

/** Legacy Up4ever-only validator kept for backwards compatibility. */
export function validateUp4EverUrl(raw: string): string | null {
  return validateExternalDownloadUrl(raw, [...UP4EVER_ALLOWED_HOSTS]);
}

/** True when the URL host belongs to Up4ever (legacy links are the common case). */
export function isUp4EverHost(raw: string): boolean {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return false;
  try {
    return hostMatchesAllowed(normalizeHostname(new URL(value).hostname), [...UP4EVER_ALLOWED_HOSTS]);
  } catch {
    return false;
  }
}

/**
 * Provider attribution for an already-validated external link, so egress can be
 * totalled per provider without a database registry. Recognises every provider
 * host in the catalog and falls back to `custom_url`.
 */
export function detectExternalProvider(raw: string): DownloadProvider {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return "custom_url";
  try {
    const detected = detectProviderForHost(normalizeHostname(new URL(value).hostname));
    return detected as DownloadProvider;
  } catch {
    return "custom_url";
  }
}
