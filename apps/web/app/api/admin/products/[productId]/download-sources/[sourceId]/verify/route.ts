import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import type { DownloadProvider } from "@/lib/types";
import {
  isSafeProbeTarget,
  probeUrlSafely,
  resolveCandidateUrl,
  safeHostLabel,
} from "@/lib/download/resolve";

export const dynamic = "force-dynamic";

const PROBE_TIMEOUT_MS = 8_000;

interface RouteParams {
  params: Promise<{ productId: string; sourceId: string }>;
}

/**
 * Verifies that a configured download source currently resolves to a reachable
 * URL and records the outcome in the existing `last_verified_at` / `error_message`
 * / `status` columns.
 *
 * This never changes priority or makes a source primary, and it never retries a
 * different source: verification is an explicit admin action.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId, sourceId } = await params;

    const { data: source, error: sourceErr } = await auth.adminDb.database
      .from("product_download_sources")
      .select(
        "id, product_id, provider, display_name, priority, is_primary, status, config, direct_download_url, file_name, file_size_bytes"
      )
      .eq("id", sourceId)
      .eq("product_id", productId)
      .maybeSingle();

    if (sourceErr || !source) {
      return NextResponse.json({ error: "Download source not found" }, { status: 404 });
    }

    const candidate = {
      id: source.id,
      provider: source.provider as DownloadProvider,
      displayName: source.display_name ?? null,
      priority: Number(source.priority ?? 100),
      isPrimary: source.is_primary === true,
      fileSizeBytes: source.file_size_bytes ?? null,
      config: source.config && typeof source.config === "object" ? source.config : {},
      directDownloadUrl: source.direct_download_url ?? null,
    };

    const url = await resolveCandidateUrl(auth.adminDb, candidate);
    if (!url) {
      const checkedAt = new Date().toISOString();
      await recordVerification(auth.adminDb, source, {
        ok: false,
        errorMessage: "Source configuration did not produce a usable download URL.",
        checkedAt,
      });
      return NextResponse.json({
        ok: false,
        provider: source.provider,
        error: "Source configuration did not produce a usable download URL.",
        checked_at: checkedAt,
      });
    }

    if (!isSafeProbeTarget(url)) {
      const checkedAt = new Date().toISOString();
      const errorMessage = "Resolved URL points at a private or unsupported host; probe refused.";
      await recordVerification(auth.adminDb, source, { ok: false, errorMessage, checkedAt });
      return NextResponse.json({ ok: false, provider: source.provider, error: errorMessage, checked_at: checkedAt });
    }

    let httpStatus: number | null = null;
    let ok = false;
    let errorMessage: string | null = null;

    try {
      // Range 0-0 keeps the probe to a single byte so verification does not pull
      // the whole package from the provider. Redirects are followed manually so
      // every hop is re-checked against the SSRF guard.
      const probe = await probeUrlSafely(
        url,
        {
          method: "GET",
          headers: { Range: "bytes=0-0", "User-Agent": "BEESOFT-Download-Verifier/1.0" },
        },
        { timeoutMs: PROBE_TIMEOUT_MS }
      );
      httpStatus = probe.status || null;
      ok = probe.ok;
      if (!ok) {
        errorMessage = probe.error || `Provider responded with HTTP ${probe.status}`;
      }
    } catch (err: any) {
      errorMessage =
        err?.name === "TimeoutError" || err?.name === "AbortError"
          ? `Probe timed out after ${PROBE_TIMEOUT_MS / 1000}s`
          : err?.message || "Probe request failed";
    }

    const checkedAt = new Date().toISOString();
    await recordVerification(auth.adminDb, source, { ok, errorMessage, checkedAt });

    return NextResponse.json({
      ok,
      provider: source.provider,
      http_status: httpStatus,
      host: safeHostLabel(url),
      error: errorMessage,
      checked_at: checkedAt,
    });
  } catch (err: any) {
    console.error("Error verifying download source:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

async function recordVerification(
  adminDb: any,
  source: any,
  input: { ok: boolean; errorMessage: string | null; checkedAt: string }
) {
  const update: Record<string, any> = {
    error_message: input.ok ? null : input.errorMessage,
    updated_at: input.checkedAt,
  };

  if (input.ok) {
    update.last_verified_at = input.checkedAt;
    // Do not silently re-enable a source the admin disabled on purpose.
    if (source.status !== "inactive") update.status = "active";
  } else if (source.status !== "inactive") {
    update.status = "error";
  }

  const { error } = await adminDb.database
    .from("product_download_sources")
    .update(update)
    .eq("id", source.id);

  if (error) {
    console.warn("Failed to record download source verification:", error.message);
  }
}
