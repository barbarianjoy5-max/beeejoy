import "server-only";

// ==============================================================================
// Safe orphan cleanup for public-assets objects replaced by seller uploads.
//
// Rules enforced here:
// - Only objects under an explicit allowed prefix are ever deleted.
// - The storage path is parsed from the stored public URL; anything that does
//   not look like a plain object key is rejected.
// - Callers must invoke this ONLY after the database update succeeded, and
//   must pass a "still referenced" check result — this helper never deletes
//   a URL that another record still points at.
// - All failures are logged and swallowed: cleanup must never break the
//   user-facing save that already succeeded.
// ==============================================================================

const PUBLIC_ASSETS_MARKER = "/storage/v1/object/public/public-assets/";

/** Extracts the object key from a public-assets public URL. Null if foreign. */
export function publicAssetPathFromUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const idx = url.indexOf(PUBLIC_ASSETS_MARKER);
  if (idx === -1) return null;
  let key = url.slice(idx + PUBLIC_ASSETS_MARKER.length).split("?")[0];
  try {
    key = decodeURIComponent(key);
  } catch {
    /* keep raw key */
  }
  if (!key || key.includes("..") || key.startsWith("/")) return null;
  return key;
}

export interface OrphanCheckResult {
  /** True when the object may be deleted. */
  safe: boolean;
  reason: string;
}

/**
 * Deletes a replaced public-assets object when it is provably orphaned.
 *
 * @param adminDb   privileged DB/storage client
 * @param oldUrl    previously stored public URL (may be null)
 * @param allowedPrefix  e.g. "thumbnails/" — hard allowlist per asset kind
 * @param stillReferenced  async check: returns true if ANY record still uses oldUrl
 * @param ownerHint  optional substring the key must contain (e.g. vendor id)
 */
export async function deleteReplacedPublicAsset(
  adminDb: any,
  oldUrl: string | null | undefined,
  allowedPrefix: string,
  stillReferenced: () => Promise<boolean>,
  ownerHint?: string
): Promise<OrphanCheckResult> {
  const key = publicAssetPathFromUrl(oldUrl);
  if (!key) return { safe: false, reason: "not a public-assets URL" };
  if (!key.startsWith(allowedPrefix)) {
    return { safe: false, reason: `outside allowed prefix ${allowedPrefix}` };
  }
  if (ownerHint && !key.includes(ownerHint)) {
    return { safe: false, reason: "key does not contain owner hint" };
  }

  try {
    if (await stillReferenced()) {
      return { safe: false, reason: "still referenced by another record" };
    }
  } catch (err: any) {
    // If we cannot prove it is orphaned, keep the file.
    console.warn("Orphan check failed, keeping file:", key, err?.message || err);
    return { safe: false, reason: "reference check failed" };
  }

  const { error } = await adminDb.storage.from("public-assets").remove([key]);
  if (error) {
    console.warn("Orphaned asset cleanup failed (file kept):", key, error?.message || error);
    return { safe: false, reason: "storage delete failed" };
  }
  return { safe: true, reason: "deleted" };
}
