// ==============================================================================
// BEESOFT Package Upload Adapters (server-only)
//
// The upload destination is a provider decision, not a hardcoded Up4ever call.
// Today the only server-side adapter is Up4ever (external hosting), which is the
// configured default. Selecting a different provider here requires an adapter
// implementation; the admin-managed provider registry will pick the adapter by
// id once the `download_providers` table exists.
// ==============================================================================

import "server-only";

import {
  getMaxUploadBytes,
  isFeatureEnabled as isUp4EverEnabled,
  uploadFile as uploadToUp4Ever,
} from "@/lib/up4ever";
import { getProviderDefinition, isKnownProvider } from "@/lib/download/providers";

export interface UploadedPackage {
  /** Provider kind that accepted the file. */
  provider: string;
  /** Public page/link the buyer can be redirected to. */
  publicUrl: string;
  fileName: string;
  fileSize: number;
  /** Provider-native identifier (Up4ever file code). */
  fileCode: string | null;
}

const SERVER_UPLOAD_ADAPTERS = ["up4ever"] as const;

export function getPreferredUploadProvider(): string {
  const configured = (process.env.UPLOAD_PROVIDER || "").trim();
  return configured || "up4ever";
}

export function isServerUploadSupported(provider: string): boolean {
  return (SERVER_UPLOAD_ADAPTERS as readonly string[]).includes(provider);
}

export function getMaxPackageBytes(): number {
  return getMaxUploadBytes();
}

/**
 * Reports whether the configured upload provider can accept a file right now.
 * Used to fail with an actionable message instead of a provider-specific 503.
 */
export function getUploadProviderReadiness(provider = getPreferredUploadProvider()): {
  ready: boolean;
  provider: string;
  reason: string | null;
} {
  if (!isServerUploadSupported(provider)) {
    return {
      ready: false,
      provider,
      reason: `No server-side upload adapter is implemented for "${provider}". Supported: ${SERVER_UPLOAD_ADAPTERS.join(", ")}.`,
    };
  }

  if (provider === "up4ever" && !isUp4EverEnabled()) {
    return {
      ready: false,
      provider,
      reason: "Up4ever uploads are disabled. Set ENABLE_UP4EVER_UPLOAD=true or choose another provider.",
    };
  }

  return { ready: true, provider, reason: null };
}

export async function uploadPackage(
  file: File,
  provider = getPreferredUploadProvider()
): Promise<UploadedPackage> {
  const readiness = getUploadProviderReadiness(provider);
  if (!readiness.ready) {
    throw new Error(readiness.reason || "Upload provider is not ready.");
  }

  if (!isKnownProvider(provider)) {
    throw new Error(`Unknown upload provider "${provider}".`);
  }

  const definition = getProviderDefinition(provider);
  if (!definition.supportsUpload) {
    throw new Error(`Provider "${definition.label}" does not support uploads.`);
  }

  if (provider === "up4ever") {
    const result = await uploadToUp4Ever(file);
    return {
      provider,
      publicUrl: result.publicUrl,
      fileName: result.fileName,
      fileSize: result.fileSize,
      fileCode: result.fileCode,
    };
  }

  throw new Error(`No upload adapter for provider "${provider}".`);
}
