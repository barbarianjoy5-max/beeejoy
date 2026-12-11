// ==============================================================================
// BEESOFT Download URL Validation (pure, no imports)
//
// The single validation rule-set used by every layer: the seller dashboard
// form, the seller POST/PUT API routes, the admin download-source API, the
// resolver and the verification probe.
//
// It is deliberately free of imports and of `server-only` so the browser form
// can run the exact same structural checks the API enforces, and so it can be
// unit tested with plain `node --test`.
//
// Approval model
// --------------
// `PROVIDER_DEFAULT_HOSTS` lists the hosts each built-in provider kind owns.
// `SHARED_APPROVED_HOSTS` lists additional public file hosts that are accepted
// without configuration (Dropbox, OneDrive, MediaFire). Everything else must be
// approved by an admin (site setting `download_approved_hosts`) or through the
// EXTERNAL_DOWNLOAD_ALLOWED_HOSTS environment variable. Up4ever is just one
// entry in that list - it is never special-cased into being the only host.
// ==============================================================================

export type DownloadUrlErrorCode =
  | "missing"
  | "invalid"
  | "not_https"
  | "credentials"
  | "no_path"
  | "private_host"
  | "host_not_approved";

export interface DownloadUrlValidationResult {
  ok: boolean;
  /** Normalised URL when `ok` is true. */
  url: string | null;
  /** Lowercased hostname of the parsed URL (null when unparseable). */
  host: string | null;
  /** Matched provider kind, or `custom_url` for approved non-provider hosts. */
  provider: string | null;
  /** Machine-readable failure reason so callers can behave differently. */
  code: DownloadUrlErrorCode | null;
  /** Ready-to-display explanation for the user. */
  message: string | null;
}

export interface ValidateDownloadUrlOptions {
  /**
   * Full approved-host list. Callers that have extra context (admin-approved
   * hosts from the database, environment hosts) pass it here; otherwise the
   * built-in list is used.
   */
  approvedHosts?: readonly string[];
}

/** Hosts owned by each built-in provider kind (subdomains match as well). */
export const PROVIDER_DEFAULT_HOSTS: Readonly<Record<string, readonly string[]>> = {
  insforge_storage: [],
  vercel_blob: ["blob.vercel-storage.com"],
  google_drive: ["drive.google.com", "docs.google.com", "drive.usercontent.google.com"],
  mega: ["mega.nz", "mega.co.nz"],
  pixeldrain: ["pixeldrain.com"],
  gofile: ["gofile.io"],
  up4ever: ["up-4ever.net"],
  custom_url: [],
};

/**
 * Public hosts accepted out of the box even though they are not a provider
 * kind of their own. They are attributed to `custom_url` for egress totals.
 */
export const SHARED_APPROVED_HOSTS: readonly string[] = [
  "dropbox.com",
  "dropboxusercontent.com",
  "1drv.ms",
  "onedrive.live.com",
  "mediafire.com",
];

export const UP4EVER_HOSTS: readonly string[] = PROVIDER_DEFAULT_HOSTS.up4ever;

/** Human-readable provider names used in error messages and admin help. */
export const PROVIDER_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  insforge_storage: "InsForge Storage",
  vercel_blob: "Vercel Blob",
  google_drive: "Google Drive",
  mega: "MEGA",
  pixeldrain: "Pixeldrain",
  gofile: "Gofile",
  up4ever: "Up4ever",
  custom_url: "Custom URL",
};

const MAX_MESSAGE_URL_LENGTH = 120;

function truncate(value: string): string {
  return value.length > MAX_MESSAGE_URL_LENGTH
    ? `${value.slice(0, MAX_MESSAGE_URL_LENGTH)}...`
    : value;
}

/** Lowercases a hostname and drops brackets/trailing dots. */
export function normalizeHostname(rawHostname: string): string {
  return String(rawHostname || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
}

/**
 * True for loopback, RFC1918, CGNAT, link-local, multicast/reserved, IPv6
 * literals and internal-only names. Used both when saving a URL and on every
 * redirect hop of a server-side probe.
 */
export function isPrivateOrInternalHost(rawHostname: string): boolean {
  const host = normalizeHostname(rawHostname);
  if (!host) return true;

  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host.endsWith(".home.arpa") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  if (host === "0.0.0.0" || host === "::" || host === "::1") return true;
  // Any remaining IPv6 literal (link-local, unique-local, IPv4-mapped) is used
  // to reach metadata services, so none of them are accepted.
  if (host.includes(":")) return true;

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return isPrivateIpv4(host);
  // Bare integer/hex forms are normalised by the URL parser, but keep a guard.
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/.test(host)) return true;

  return false;
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true; // IETF protocol assignments
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast, reserved, broadcast
  return false;
}

/** Matches an approved entry against the host itself and its subdomains. */
export function hostMatches(rawHostname: string, approved: readonly string[]): boolean {
  const host = normalizeHostname(rawHostname);
  if (!host) return false;
  return approved.some((entry) => {
    const candidate = normalizeHostname(entry).replace(/^\*\./, "");
    if (!candidate) return false;
    return host === candidate || host.endsWith(`.${candidate}`);
  });
}

/** Every host accepted without admin configuration. */
export function collectDefaultApprovedHosts(): string[] {
  const hosts = new Set<string>();
  for (const list of Object.values(PROVIDER_DEFAULT_HOSTS)) {
    for (const host of list) hosts.add(normalizeHostname(host));
  }
  for (const host of SHARED_APPROVED_HOSTS) hosts.add(normalizeHostname(host));
  return [...hosts].filter(Boolean);
}

/** Provider kind that owns a host, or `custom_url` when it owns none. */
export function detectProviderForHost(rawHostname: string): string {
  for (const [provider, hosts] of Object.entries(PROVIDER_DEFAULT_HOSTS)) {
    if (hosts.length > 0 && hostMatches(rawHostname, hosts)) return provider;
  }
  return "custom_url";
}

/**
 * Normalises one admin-entered host. Accepts "example.com", "*.example.com" or
 * a pasted URL and returns the bare hostname, or null when unusable.
 */
export function normalizeApprovedHostEntry(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    try {
      candidate = new URL(candidate).hostname;
    } catch {
      return null;
    }
  } else if (candidate.includes("/")) {
    candidate = candidate.split("/")[0];
  }

  const host = normalizeHostname(candidate).replace(/^\*\./, "");
  if (!host) return null;
  if (host.includes("@") || host.includes(":")) return null;
  if (isPrivateOrInternalHost(host)) return null;
  // Must look like a registrable hostname ("example.com"), never a bare label.
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
    return null;
  }
  return host;
}

/** Normalises a list of admin-entered hosts, dropping blanks/duplicates. */
export function normalizeApprovedHostList(values: unknown, limit = 200): string[] {
  const input = Array.isArray(values)
    ? values
    : typeof values === "string"
      ? values.split(/[\s,]+/)
      : [];
  const hosts: string[] = [];
  for (const value of input) {
    const host = normalizeApprovedHostEntry(value);
    if (host && !hosts.includes(host)) hosts.push(host);
    if (hosts.length >= limit) break;
  }
  return hosts;
}

function failure(
  code: DownloadUrlErrorCode,
  message: string,
  extras: Partial<DownloadUrlValidationResult> = {}
): DownloadUrlValidationResult {
  return { ok: false, url: null, host: null, provider: null, code, message, ...extras };
}

function success(
  url: string,
  host: string,
  provider: string
): DownloadUrlValidationResult {
  return { ok: true, url, host, provider, code: null, message: null };
}

export function describeUnapprovedHost(host: string): string {
  return (
    `"${host}" is not an approved download host. Use a supported provider ` +
    `(Google Drive, Dropbox, Pixeldrain, MEGA, Gofile, OneDrive, MediaFire, Up4ever) ` +
    `or ask an admin to approve "${host}" in Admin → Download Operations → ` +
    `Approved download hosts (site setting "download_approved_hosts", or the ` +
    `EXTERNAL_DOWNLOAD_ALLOWED_HOSTS environment variable).`
  );
}

/**
 * Validates an external download link.
 *
 * Rules: HTTPS only, no embedded credentials, no loopback/private/internal
 * addresses, must point at a path (not a bare origin) and the host must be
 * approved. Anything that is not Up4ever is accepted as long as its host is on
 * the approved list - the validator never hardcodes Up4ever as the only host.
 */
export function validateDownloadUrl(
  raw: unknown,
  options: ValidateDownloadUrlOptions = {}
): DownloadUrlValidationResult {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return failure("missing", "Enter a download link.");

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return failure(
      "invalid",
      `"${truncate(text)}" is not a valid URL. Paste the complete link, including https://.`
    );
  }

  if (url.protocol !== "https:") {
    const scheme = url.protocol.replace(/:$/, "") || "unknown";
    return failure(
      "not_https",
      `Download links must use HTTPS (this link uses "${scheme}"). Replace it with the https:// address of the same file.`
    );
  }

  if (url.username || url.password) {
    return failure(
      "credentials",
      "Remove the username and password from the link. Download URLs must not embed credentials."
    );
  }

  const host = normalizeHostname(url.hostname);
  if (!host) {
    return failure("invalid", "The link has no host name.");
  }

  if (isPrivateOrInternalHost(host)) {
    return failure(
      "private_host",
      `"${host}" is a local or private network address. Download links must point at a public host.`
    );
  }

  if (!url.pathname || url.pathname === "/") {
    return failure(
      "no_path",
      `"${truncate(text)}" points at a domain root. Paste the link to the file or its download page.`
    );
  }

  const approved =
    options.approvedHosts && options.approvedHosts.length > 0
      ? options.approvedHosts
      : collectDefaultApprovedHosts();

  if (!hostMatches(host, approved)) {
    return failure("host_not_approved", describeUnapprovedHost(host), { host });
  }

  return success(url.toString(), host, detectProviderForHost(host));
}
