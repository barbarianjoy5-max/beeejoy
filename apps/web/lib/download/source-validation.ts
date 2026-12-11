// ==============================================================================
// BEESOFT Download Source URL Validation (admin-configured sources)
//
// Admin-managed sources skip the seller approval list (the admin is choosing the
// destination explicitly) but must still be public HTTPS URLs without embedded
// credentials, so a typo or a copy/paste of an internal address cannot turn the
// download route into an SSRF gadget.
// ==============================================================================

import { validateHttpsUrl } from "@/lib/external-download";

/** Config keys that hold a destination URL for at least one provider kind. */
const CONFIG_URL_FIELDS = ["url", "public_url", "blob_url", "direct_download_url"] as const;

export interface SourceUrlValidation {
  ok: boolean;
  error: string | null;
  /** Normalised values, ready to persist. */
  config: Record<string, any>;
  directDownloadUrl: string | null;
}

function checkOne(value: unknown, label: string): { ok: true; url: string } | { ok: false; error: string } {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return { ok: false, error: `${label} is empty.` };

  const validated = validateHttpsUrl(raw);
  if (!validated) {
    return {
      ok: false,
      error:
        `${label} must be a public HTTPS URL without a username/password ` +
        `(got "${raw.length > 80 ? `${raw.slice(0, 80)}...` : raw}").`,
    };
  }
  return { ok: true, url: validated };
}

/**
 * Validates every URL-shaped field of a download source payload.
 * Absent fields are left alone; only supplied values are checked.
 */
export function validateDownloadSourceUrls(body: {
  config?: Record<string, any> | null;
  direct_download_url?: unknown;
}): SourceUrlValidation {
  const config: Record<string, any> =
    body.config && typeof body.config === "object" ? { ...body.config } : {};

  for (const field of CONFIG_URL_FIELDS) {
    const value = config[field];
    if (value === undefined || value === null || value === "") continue;
    const result = checkOne(value, `config.${field}`);
    if (!result.ok) {
      return { ok: false, error: result.error, config, directDownloadUrl: null };
    }
    config[field] = result.url;
  }

  let directDownloadUrl: string | null = null;
  const rawDirect = body.direct_download_url;
  if (rawDirect !== undefined && rawDirect !== null && rawDirect !== "") {
    const result = checkOne(rawDirect, "Direct download URL");
    if (!result.ok) {
      return { ok: false, error: result.error, config, directDownloadUrl: null };
    }
    directDownloadUrl = result.url;
  }

  return { ok: true, error: null, config, directDownloadUrl };
}
