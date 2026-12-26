// ==============================================================================
// BEESOFT Download Resolution (server-only)
//
// One place that turns a product's download sources into an ordered list of
// candidate URLs. The public download route and the admin download/verify
// endpoints all use this so the ordering and validation rules cannot drift.
//
// Egress accounting note: bytes are ESTIMATED from the recorded package size at
// redirect time. The file body never passes through this app for external
// providers, and a signed URL is handed to the browser for Supabase Storage, so
// true byte counts are not observable here.
// ==============================================================================

import "server-only";

import type { DownloadProvider } from "@/lib/types";
import { validateExternalDownloadUrl, validateHttpsUrl } from "@/lib/external-download";
import { isPrivateOrInternalHost, normalizeHostname } from "@/lib/download/url-validation";

export const DEFAULT_SUPABASE_BUCKET = "software-packages";

export const EGRESS_MEASUREMENT_ESTIMATED = "estimated" as const;

export interface DownloadCandidate {
  id: string;
  provider: DownloadProvider;
  displayName: string | null;
  priority: number;
  isPrimary: boolean;
  fileSizeBytes: number | null;
  config: Record<string, any>;
  directDownloadUrl: string | null;
}

export interface ResolvedDownload {
  url: string;
  provider: DownloadProvider;
  sourceId: string | null;
  displayName: string | null;
  estimatedBytes: number | null;
}

export interface ResolveAttempt {
  sourceId: string;
  provider: string;
  displayName: string | null;
  reason: string;
}

/**
 * Accepts admin-supplied direct links. The host is chosen by the admin, so the
 * approval list is not applied here, but the URL still has to be HTTPS, carry no
 * credentials and point at a public host (SSRF guard shared with the seller
 * validator).
 */
function validateDirectUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return validateHttpsUrl(raw);
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readPositiveNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed);
}

export function estimateTransferBytes(candidate: DownloadCandidate): number | null {
  return (
    readPositiveNumber(candidate.fileSizeBytes) ??
    readPositiveNumber((candidate.config || {}).file_size_bytes)
  );
}

/**
 * Loads active download sources for a product, including their config.
 * Uses the privileged client so provider credentials never reach the browser.
 */
export async function loadDownloadCandidates(
  adminDb: any,
  productId: string
): Promise<DownloadCandidate[]> {
  const { data, error } = await adminDb.database
    .from("product_download_sources")
    .select(
      "id, provider, display_name, priority, is_primary, status, config, direct_download_url, file_name, file_size_bytes"
    )
    .eq("product_id", productId)
    .eq("status", "active")
    .order("priority", { ascending: true });

  if (error || !Array.isArray(data)) {
    if (error) console.warn("Failed to load download sources:", error.message);
    return [];
  }

  return data.map((row: any) => ({
    id: row.id,
    provider: row.provider as DownloadProvider,
    displayName: row.display_name ?? null,
    priority: Number(row.priority ?? 100),
    isPrimary: row.is_primary === true,
    fileSizeBytes: row.file_size_bytes ?? null,
    config: row.config && typeof row.config === "object" ? row.config : {},
    directDownloadUrl: row.direct_download_url ?? null,
  }));
}

/**
 * Primary first, then priority ascending. `preferredSourceId` lets a visitor
 * explicitly pick a mirror without changing stored priorities.
 */
export function orderDownloadCandidates(
  candidates: DownloadCandidate[],
  preferredSourceId?: string | null
): DownloadCandidate[] {
  const ordered = [...candidates].sort((a, b) => {
    if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) {
      return a.isPrimary ? -1 : 1;
    }
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.id.localeCompare(b.id);
  });

  if (!preferredSourceId) return ordered;

  const preferredIndex = ordered.findIndex((candidate) => candidate.id === preferredSourceId);
  if (preferredIndex <= 0) return ordered;

  const preferred = ordered[preferredIndex];
  return [preferred, ...ordered.filter((_, index) => index !== preferredIndex)];
}

/** Builds the redirect target for one candidate, or null when unusable. */
export async function resolveCandidateUrl(
  adminDb: any,
  candidate: DownloadCandidate
): Promise<string | null> {
  const config = candidate.config || {};

  switch (candidate.provider) {
    case "supabase_storage": {
      const bucket = readString(config.bucket) || DEFAULT_SUPABASE_BUCKET;
      const path = readString(config.path);
      if (!path) return null;
      const { data, error } = await adminDb.storage.from(bucket).createSignedUrl(path, 60);
      if (error || !data?.signedUrl) {
        console.warn(
          `Supabase Storage signed URL failed for ${bucket}/${path}:`,
          error?.message || "no signedUrl"
        );
        return null;
      }
      return data.signedUrl as string;
    }

    case "vercel_blob": {
      return validateDirectUrl(config.blob_url) || validateDirectUrl(candidate.directDownloadUrl);
    }

    case "google_drive": {
      const fileId = readString(config.file_id);
      if (fileId) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
      }
      return validateDirectUrl(candidate.directDownloadUrl);
    }

    case "mega": {
      const fileId = readString(config.file_id);
      const fileKey = readString(config.file_key);
      if (fileId && fileKey) {
        return `https://mega.nz/file/${encodeURIComponent(fileId)}#${encodeURIComponent(fileKey)}`;
      }
      return validateDirectUrl(candidate.directDownloadUrl);
    }

    case "pixeldrain": {
      const fileId = readString(config.file_id);
      if (fileId) {
        return `https://pixeldrain.com/api/file/${encodeURIComponent(fileId)}`;
      }
      return validateDirectUrl(candidate.directDownloadUrl);
    }

    case "gofile": {
      const fileId = readString(config.file_id);
      if (fileId) {
        return `https://gofile.io/d/${encodeURIComponent(fileId)}`;
      }
      return validateDirectUrl(candidate.directDownloadUrl);
    }

    case "up4ever": {
      // Legacy metadata stored the public page URL; accept it first, then the
      // file code. Both must stay inside the external allowlist.
      const publicUrl = readString(config.public_url) || readString(candidate.directDownloadUrl);
      if (publicUrl) {
        const validated = validateExternalDownloadUrl(publicUrl);
        if (validated) return validated;
      }
      const fileCode = readString(config.file_code);
      if (fileCode) {
        return `https://www.up-4ever.net/${encodeURIComponent(fileCode)}`;
      }
      return null;
    }

    case "custom_url": {
      return validateDirectUrl(config.url) || validateDirectUrl(candidate.directDownloadUrl);
    }

    default:
      return validateDirectUrl(candidate.directDownloadUrl);
  }
}

/**
 * Walks the ordered candidates and returns the first one that produces a usable
 * URL. This is the fallback chain: a broken source never blocks the download as
 * long as a later source can be resolved.
 */
export async function resolveFirstAvailable(
  adminDb: any,
  candidates: DownloadCandidate[]
): Promise<{ resolved: ResolvedDownload | null; attempts: ResolveAttempt[] }> {
  const attempts: ResolveAttempt[] = [];

  for (const candidate of candidates) {
    let url: string | null = null;
    let reason = "unresolved";

    try {
      url = await resolveCandidateUrl(adminDb, candidate);
    } catch (err: any) {
      reason = err?.message || "resolution error";
      console.warn(`Download source ${candidate.id} (${candidate.provider}) threw:`, err);
    }

    if (!url) {
      attempts.push({
        sourceId: candidate.id,
        provider: candidate.provider,
        displayName: candidate.displayName,
        reason,
      });
      continue;
    }

    return {
      resolved: {
        url,
        provider: candidate.provider,
        sourceId: candidate.id,
        displayName: candidate.displayName,
        estimatedBytes: estimateTransferBytes(candidate),
      },
      attempts,
    };
  }

  return { resolved: null, attempts };
}

/**
 * Records estimated egress for a resolved download.
 *
 * `bucket_name` keeps the historical `external:<provider>` convention for
 * non-Supabase Storage providers so the existing admin summary can separate hosts
 * without a schema change. A provider/measurement column is part of the pending
 * migration; until then every row here is an ESTIMATE.
 */
export async function logEstimatedEgress(
  adminDb: any,
  params: {
    productId: string;
    candidate: DownloadCandidate | null;
    resolved: ResolvedDownload;
    bytes: number | null;
    req: Request;
  }
): Promise<void> {
  const bytes = Number(params.bytes || 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return;

  const { candidate, resolved, productId, req } = params;
  const isSupabaseStorage = resolved.provider === "supabase_storage";
  const bucket = isSupabaseStorage
    ? readString(candidate?.config?.bucket) || DEFAULT_SUPABASE_BUCKET
    : `external:${resolved.provider}`;

  // Legacy sources have no stored path, so fall back to the destination host
  // (never the full URL: signed query strings must not be persisted).
  const objectPath =
    readString(candidate?.config?.path) ||
    readString(candidate?.directDownloadUrl) ||
    readString(candidate?.config?.file_name) ||
    safeHostLabel(resolved.url) ||
    "unknown";

  const userAgent = (req.headers.get("user-agent") || "download-handler").slice(0, 250);
  const referrer = (req.headers.get("referer") || "web").slice(0, 250);

  try {
    const { error } = await adminDb.database.rpc("log_storage_egress", {
      p_bucket_name: bucket,
      p_object_path: objectPath,
      p_bytes_transferred: Math.round(bytes),
      p_product_id: productId,
      p_download_source_id: resolved.sourceId || null,
      p_user_agent: userAgent,
      p_referrer: referrer,
    });
    if (error) {
      console.warn("log_storage_egress RPC warning:", error.message);
    }
  } catch (err) {
    console.warn("Failed to log storage egress:", err);
  }
}

/**
 * Basic SSRF guard for server-side verification probes. Rejects loopback,
 * link-local, CGNAT and RFC1918 targets before any request is made.
 *
 * This is a string-level filter: it stops the obvious cases (including the
 * decimal/hex/IPv4-mapped forms a URL parser normalises for us) but it cannot
 * defend against a public hostname that resolves to a private address. Callers
 * that follow redirects must re-run this check on every hop.
 */
export function isSafeProbeTarget(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;

  // Shared with the seller/admin URL validator so both layers reject exactly
  // the same loopback, RFC1918, CGNAT, link-local and IPv6 targets.
  return !isPrivateOrInternalHost(normalizeHostname(url.hostname));
}

/** Redirect statuses a verification probe is willing to follow. */
const PROBE_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Follows a probe target hop by hop, re-validating every destination, so a
 * public URL cannot bounce the server into an internal address.
 */
export async function probeUrlSafely(
  initialUrl: string,
  init: RequestInit,
  { maxHops = 3, timeoutMs = 8000 } = {}
): Promise<{ ok: boolean; status: number; finalUrl: string; error: string | null }> {
  let current = initialUrl;

  for (let hop = 0; hop <= maxHops; hop += 1) {
    if (!isSafeProbeTarget(current)) {
      return { ok: false, status: 0, finalUrl: current, error: "Blocked: target host is not allowed" };
    }

    const res = await fetch(current, {
      ...init,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (PROBE_REDIRECT_STATUSES.has(res.status)) {
      const location = res.headers.get("location");
      await releaseBody(res);
      if (!location) {
        return { ok: false, status: res.status, finalUrl: current, error: "Redirect without a Location header" };
      }
      current = new URL(location, current).toString();
      continue;
    }

    await releaseBody(res);
    return {
      ok: res.ok,
      status: res.status,
      finalUrl: current,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  }

  return { ok: false, status: 0, finalUrl: current, error: "Too many redirects" };
}

/** Frees the connection without downloading the probe response body. */
async function releaseBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    /* ignore */
  }
}

/** Hostname of a URL for display; never leaks signed query strings. */
export function safeHostLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return "unknown";
  }
}

export { validateHttpsUrl };
