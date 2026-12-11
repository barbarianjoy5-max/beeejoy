// ==============================================================================
// BEESOFT Download Provider Catalog
//
// Single source of truth for everything the UI/admin needs to know about a
// download provider kind. Nothing here talks to the database: the catalog is
// static metadata so it stays importable from client components.
//
// Admin-managed provider *instances* (custom hosts, credentials, enable/disable)
// require the `download_providers` table, which is a pending migration. Until
// that lands, `PROVIDER_CATALOG` is the registry and `provider` (the existing
// enum column) is what each download source stores.
// ==============================================================================

import { DownloadProvider, DOWNLOAD_PROVIDERS } from "@/lib/types";

export interface ProviderDefinition {
  provider: DownloadProvider;
  /** Human label shown in admin dropdowns and source badges. */
  label: string;
  /** One-line description used in admin help text. */
  summary: string;
  /** Help text rendered under the source config editor. */
  configHelp: string;
  /** Shape of the `config` JSONB for this provider (used as editor placeholder). */
  configTemplate: Record<string, unknown>;
  /** True when the app can push a package into this provider (not just link it). */
  supportsUpload: boolean;
  /**
   * True when the destination typically shows third-party ad pages or
   * interstitials before the file is served. Used to warn admins that a source
   * is not "ad-free", never to change behaviour automatically.
   */
  adInterstitial: boolean;
}

const CATALOG: Record<DownloadProvider, ProviderDefinition> = {
  insforge_storage: {
    provider: "insforge_storage",
    label: "InsForge Storage",
    summary: "Private bucket delivered through short-lived signed URLs.",
    configHelp:
      "Bucket name and object path inside InsForge Storage. The admin panel can upload the file first, which fills these fields automatically.",
    configTemplate: {
      bucket: "software-packages",
      path: "releases/filename.zip",
      file_size_bytes: 12345678,
    },
    supportsUpload: true,
    adInterstitial: false,
  },
  vercel_blob: {
    provider: "vercel_blob",
    label: "Vercel Blob",
    summary: "Public Blob/CDN object served directly from Vercel edge storage.",
    configHelp:
      "Paste the public Blob URL returned by Vercel Blob. Delivery happens from Blob storage, so the file body does not pass through this app.",
    configTemplate: {
      blob_url: "https://xxx.blob.vercel-storage.com/packages/file.zip",
      pathname: "packages/file.zip",
      file_size_bytes: 12345678,
    },
    supportsUpload: false,
    adInterstitial: false,
  },
  google_drive: {
    provider: "google_drive",
    label: "Google Drive",
    summary: "Google Drive file shared with a direct download link.",
    configHelp:
      "Google Drive file ID from the shareable link. Drive may show a virus-scan interstitial for large files.",
    configTemplate: {
      file_id: "1abc...",
      file_name: "software.zip",
      file_size_bytes: 12345678,
    },
    supportsUpload: false,
    adInterstitial: true,
  },
  mega: {
    provider: "mega",
    label: "MEGA",
    summary: "MEGA file link including the decryption key.",
    configHelp: "MEGA file ID and decryption key from the MEGA export link.",
    configTemplate: {
      file_id: "abc123",
      file_key: "xyz",
      file_name: "software.zip",
      file_size_bytes: 12345678,
    },
    supportsUpload: false,
    adInterstitial: true,
  },
  pixeldrain: {
    provider: "pixeldrain",
    label: "Pixeldrain",
    summary: "Pixeldrain direct API download link.",
    configHelp: "Pixeldrain file ID taken from the download page URL.",
    configTemplate: {
      file_id: "abc123",
      file_name: "software.zip",
      file_size_bytes: 12345678,
    },
    supportsUpload: false,
    adInterstitial: false,
  },
  gofile: {
    provider: "gofile",
    label: "Gofile",
    summary: "Gofile folder/file share link.",
    configHelp: "Gofile content ID from the share URL.",
    configTemplate: {
      file_id: "abc123",
      file_name: "software.zip",
      file_size_bytes: 12345678,
    },
    supportsUpload: false,
    adInterstitial: true,
  },
  up4ever: {
    provider: "up4ever",
    label: "Up4ever",
    summary: "Legacy external host used by existing free products.",
    configHelp:
      "Up4ever file code (from an upload) plus the optional public page URL. Existing products that only have an Up4ever link keep working through the legacy metadata fallback.",
    configTemplate: {
      file_code: "ABC123",
      file_name: "software.zip",
      file_size_bytes: 12345678,
      public_url: "https://www.up-4ever.net/...",
    },
    supportsUpload: true,
    adInterstitial: true,
  },
  custom_url: {
    provider: "custom_url",
    label: "Custom URL",
    summary: "Any https/https download URL, optionally with request headers.",
    configHelp:
      "Direct download URL. Optional headers are sent by the provider only; keep credentials out of this field when a public read policy exists.",
    configTemplate: {
      url: "https://example.com/file.zip",
      file_name: "software.zip",
      file_size_bytes: 12345678,
      headers: {},
    },
    supportsUpload: false,
    adInterstitial: false,
  },
};

export const PROVIDER_CATALOG: ProviderDefinition[] = DOWNLOAD_PROVIDERS.map(
  (provider) => CATALOG[provider]
);

export function isKnownProvider(value: unknown): value is DownloadProvider {
  return typeof value === "string" && DOWNLOAD_PROVIDERS.includes(value as DownloadProvider);
}

export function getProviderDefinition(provider: string): ProviderDefinition {
  if (isKnownProvider(provider)) {
    return CATALOG[provider];
  }
  // Unknown kinds can only exist if the database enum is extended ahead of this
  // catalog; degrade to a neutral definition instead of throwing at render time.
  return {
    provider: "custom_url",
    label: provider || "Unknown provider",
    summary: "Provider not described by this build of the catalog.",
    configHelp: "Provider-specific configuration in JSON format.",
    configTemplate: {},
    supportsUpload: false,
    adInterstitial: false,
  };
}

export function getProviderLabel(provider: string): string {
  return getProviderDefinition(provider).label;
}

export function getProviderConfigTemplateJson(provider: string): string {
  return JSON.stringify(getProviderDefinition(provider).configTemplate, null, 2);
}

export function isAdHostedProvider(provider: string): boolean {
  return getProviderDefinition(provider).adInterstitial;
}

/** Providers that can be used as the destination of an upload pipeline. */
export function listUploadCapableProviders(): ProviderDefinition[] {
  return PROVIDER_CATALOG.filter((definition) => definition.supportsUpload);
}
