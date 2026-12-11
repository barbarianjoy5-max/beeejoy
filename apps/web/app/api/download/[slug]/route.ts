import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/insforge-server";
import { detectExternalProvider, validateExternalDownloadUrl } from "@/lib/external-download";
import { getApprovedExternalHosts } from "@/lib/download/approved-hosts";
import { getProviderLabel } from "@/lib/download/providers";
import type { DownloadCandidate, ResolvedDownload } from "@/lib/download/resolve";
import {
  DEFAULT_INSFORGE_BUCKET,
  loadDownloadCandidates,
  logEstimatedEgress,
  orderDownloadCandidates,
  resolveCandidateUrl,
  resolveFirstAvailable,
} from "@/lib/download/resolve";
import { checkDownloadRateLimit, getClientKey } from "@/lib/download/rate-limit";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

interface ResolvedProductDownload {
  resolved: ResolvedDownload;
  candidate: DownloadCandidate | null;
  via: "source" | "legacy_metadata" | "release";
}

function noStoreJson(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function noStoreRedirect(url: string, status = 302): NextResponse {
  return NextResponse.redirect(url, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

/** NextResponse.redirect requires an absolute URL. */
function absoluteUrl(req: NextRequest, path: string): string {
  return new URL(path, req.url).toString();
}

/** Sends the visitor back to the product page with a reason instead of raw JSON. */
function productPageUrl(slug: string, code: string): string {
  return `/products/${encodeURIComponent(slug)}?download=${encodeURIComponent(code)}`;
}

function productPageRedirect(req: NextRequest, slug: string, code: string): NextResponse {
  return noStoreRedirect(absoluteUrl(req, productPageUrl(slug, code)));
}

async function getFreeDownloadPauseState(
  adminDb: any
): Promise<{ isPaused: boolean; reason: string | null }> {
  try {
    const { data, error } = await adminDb.database
      .from("free_download_controls")
      .select("is_paused, pause_reason")
      .limit(1)
      .maybeSingle();
    if (error || !data) return { isPaused: false, reason: null };
    return {
      isPaused: data.is_paused === true,
      reason:
        typeof data.pause_reason === "string" && data.pause_reason.trim()
          ? data.pause_reason.trim()
          : null,
    };
  } catch {
    return { isPaused: false, reason: null };
  }
}

/**
 * Best known package size for a product. Used as the ESTIMATE recorded for
 * legacy external links, which carry no size of their own. Returns null when
 * nothing is known, in which case no estimated egress is recorded.
 */
async function loadKnownPackageBytes(adminDb: any, product: any): Promise<number | null> {
  const metadata = product.metadata || {};
  const fromMetadata = Number(
    metadata.file_size_bytes ?? metadata.file_size ?? metadata.package_size_bytes
  );
  if (Number.isFinite(fromMetadata) && fromMetadata > 0) return Math.round(fromMetadata);

  const { data: release, error } = await adminDb.database
    .from("software_releases")
    .select("file_size_bytes")
    .eq("product_id", product.id)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !release) return null;
  const size = Number(release.file_size_bytes);
  return Number.isFinite(size) && size > 0 ? Math.round(size) : null;
}

/**
 * Resolves the download for a product through the configured sources first, then
 * the legacy metadata fields, then the legacy release table. Keeping the legacy
 * branches last is what preserves every pre-existing Up4ever product.
 */
async function resolveProductDownload(
  adminDb: any,
  product: any,
  preferredSourceId?: string | null
): Promise<ResolvedProductDownload | null> {
  const candidates = await loadDownloadCandidates(adminDb, product.id);
  const ordered = orderDownloadCandidates(candidates, preferredSourceId);

  if (ordered.length > 0) {
    const { resolved } = await resolveFirstAvailable(adminDb, ordered);
    if (resolved) {
      const candidate = ordered.find((item) => item.id === resolved.sourceId) || null;
      return { resolved, candidate, via: "source" };
    }
  }

  const metadata = product.metadata || {};

  if (
    typeof metadata.up4ever_public_url === "string" ||
    typeof metadata.external_download_url === "string"
  ) {
    // Both legacy keys are tried in priority order: the Up4ever-specific key
    // first (older records), then the generic key written by newer code. Both
    // are checked against the same approved-host list the seller API uses, so
    // an admin-approved host saved through the seller form still downloads.
    const approvedHosts = await getApprovedExternalHosts(adminDb);
    const legacyUrls = [
      validateExternalDownloadUrl(metadata.up4ever_public_url, approvedHosts),
      validateExternalDownloadUrl(metadata.external_download_url, approvedHosts),
    ];
    const legacyUrl = legacyUrls.find((value): value is string => Boolean(value));

    if (legacyUrl) {
      const provider = detectExternalProvider(legacyUrl);
      return {
        via: "legacy_metadata",
        candidate: null,
        resolved: {
          url: legacyUrl,
          provider,
          sourceId: null,
          displayName:
            provider === "custom_url"
              ? "External link (legacy)"
              : `${getProviderLabel(provider)} (legacy link)`,
          estimatedBytes: await loadKnownPackageBytes(adminDb, product),
        },
      };
    }
  }

  const { data: release, error: relErr } = await adminDb.database
    .from("software_releases")
    .select("storage_path, file_size_bytes")
    .eq("product_id", product.id)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!relErr && release?.storage_path) {
    const releaseCandidate: DownloadCandidate = {
      id: `release:${product.id}`,
      provider: "insforge_storage",
      displayName: "InsForge Storage release",
      priority: 100,
      isPrimary: false,
      fileSizeBytes: release.file_size_bytes ?? null,
      config: { bucket: DEFAULT_INSFORGE_BUCKET, path: release.storage_path },
      directDownloadUrl: null,
    };
    const url = await resolveCandidateUrl(adminDb, releaseCandidate);
    if (url) {
      return {
        via: "release",
        candidate: releaseCandidate,
        resolved: {
          url,
          provider: "insforge_storage",
          sourceId: null,
          displayName: releaseCandidate.displayName,
          estimatedBytes: release.file_size_bytes ?? null,
        },
      };
    }
  }

  return null;
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  return handleDownload(req, params, false);
}

export async function HEAD(req: NextRequest, { params }: RouteParams) {
  return handleDownload(req, params, true);
}

async function handleDownload(
  req: NextRequest,
  params: RouteParams["params"],
  isHead: boolean
) {
  try {
    const { slug } = await params;
    if (!slug) {
      return noStoreJson({ error: "Product slug is required" }, 400);
    }

    const { searchParams } = new URL(req.url);
    const isProbe = searchParams.get("probe") === "1";
    const wantsJson = isProbe || searchParams.get("format") === "json";
    const preferredSourceId = searchParams.get("source");

    const adminDb = getAdminClient();

    const { data: product, error: prodErr } = await adminDb.database
      .from("products")
      .select("id, title, slug, status, product_type, metadata")
      .eq("slug", slug)
      .maybeSingle();

    if (prodErr || !product) {
      return wantsJson
        ? noStoreJson({ status: "not_found", error: "Product not found" }, 404)
        : productPageRedirect(req, slug, "not_found");
    }

    if (product.status !== "published") {
      return wantsJson
        ? noStoreJson({ status: "unavailable", error: "This product is not available" }, 404)
        : productPageRedirect(req, slug, "unavailable");
    }

    if (product.product_type !== "free") {
      return wantsJson
        ? noStoreJson(
            { status: "forbidden", error: "Premium software must be ordered through the seller." },
            403
          )
        : productPageRedirect(req, slug, "premium");
    }

    const pauseState = await getFreeDownloadPauseState(adminDb);
    if (pauseState.isPaused) {
      const reason = pauseState.reason || "Free downloads are temporarily paused. Please try again later.";
      return wantsJson
        ? noStoreJson({ status: "paused", paused: true, error: reason }, 503)
        : productPageRedirect(req, slug, "paused");
    }

    // Throttle before touching providers or signing storage URLs: resolution is
    // the expensive part, so probes and already-throttled clients must not reach it.
    const limit = checkDownloadRateLimit(getClientKey(req));
    if (!limit.allowed) {
      return noStoreJson(
        {
          status: "rate_limited",
          error: "Too many downloads from this connection. Please try again shortly.",
          retry_after_seconds: limit.retryAfterSeconds,
        },
        429
      );
    }

    const resolved = await resolveProductDownload(adminDb, product, preferredSourceId);

    if (isProbe) {
      if (!resolved) {
        return noStoreJson({ status: "unavailable", error: "No download package attached" }, 404);
      }
      return noStoreJson({
        status: "available",
        provider: resolved.resolved.provider,
        display_name: resolved.resolved.displayName,
        via: resolved.via,
        estimated_bytes: resolved.resolved.estimatedBytes,
        download_url: `/api/download/${encodeURIComponent(slug)}${
          preferredSourceId ? `?source=${encodeURIComponent(preferredSourceId)}` : ""
        }`,
      });
    }

    if (!resolved) {
      return wantsJson
        ? noStoreJson({ status: "unavailable", error: "No download package attached" }, 404)
        : productPageRedirect(req, slug, "unavailable");
    }

    // Egress is recorded as an ESTIMATE from the stored package size before the
    // browser is handed to the provider; bytes actually transferred are not
    // observable from here. HEAD probes are link checks, not transfers.
    if (!isHead) {
      await logEstimatedEgress(adminDb, {
        productId: product.id,
        candidate: resolved.candidate,
        resolved: resolved.resolved,
        bytes: resolved.resolved.estimatedBytes,
        req,
      });
    }

    return noStoreRedirect(resolved.resolved.url);
  } catch (err: any) {
    console.error("Download route error:", err);
    return noStoreJson({ error: err?.message || "Internal server error" }, 500);
  }
}
