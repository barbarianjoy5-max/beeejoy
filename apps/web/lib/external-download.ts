const ALLOWED_HOSTS = new Set(["up-4ever.net", "www.up-4ever.net"]);

export function validateUp4EverUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) return null;
  if (!url.pathname || url.pathname === "/") return null;
  return url.toString();
}
