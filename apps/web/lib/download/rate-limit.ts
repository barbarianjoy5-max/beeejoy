// ==============================================================================
// BEESOFT Download Rate Limiter
//
// Deliberately simple: a per-instance sliding window so a single client cannot
// hammer the public download endpoint and burn provider egress. Serverless
// instances do not share memory, so this is a soft limit, not a security
// boundary. Set DOWNLOAD_RATE_LIMIT_PER_MINUTE=0 to disable it.
// ==============================================================================

const WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 5_000;

const hits = new Map<string, number[]>();

export function getRateLimitPerMinute(): number {
  // A blank value in .env must mean "use the default", not "disable":
  // Number("") is 0, which would silently switch limiting off.
  const raw = (process.env.DOWNLOAD_RATE_LIMIT_PER_MINUTE || "").trim();
  const parsed = raw === "" ? NaN : Number(raw);
  if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
  return 60;
}

function prune(now: number): void {
  for (const [key, timestamps] of hits) {
    const recent = timestamps.filter((ts) => now - ts < WINDOW_MS);
    if (recent.length === 0) {
      hits.delete(key);
    } else {
      hits.set(key, recent);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkDownloadRateLimit(key: string): RateLimitResult {
  const limit = getRateLimitPerMinute();
  if (limit <= 0) {
    return { allowed: true, remaining: Number.MAX_SAFE_INTEGER, retryAfterSeconds: 0 };
  }

  const now = Date.now();
  if (hits.size > MAX_TRACKED_KEYS) prune(now);

  const timestamps = (hits.get(key) || []).filter((ts) => now - ts < WINDOW_MS);

  if (timestamps.length >= limit) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    hits.set(key, timestamps);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  timestamps.push(now);
  hits.set(key, timestamps);
  return { allowed: true, remaining: limit - timestamps.length, retryAfterSeconds: 0 };
}

/** Best-effort client identity for rate limiting. */
export function getClientKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}
