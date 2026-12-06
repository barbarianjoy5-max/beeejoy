// ==============================================================================
// BEEEJOY Server-Side Up4ever API Client
// Server-only: uses UP4EVER_API_KEY from environment.
// Implements the official two-step upload flow.
// Does NOT use /api/file/direct_link (requires 'download' scope which we don't have).
// ==============================================================================

import "server-only";

const UP4EVER_BASE_URL = "https://www.up-4ever.net/api";

// Configurable upload size limit (bytes). Default 500MB = 500 * 1024 * 1024
// Override with UP4EVER_MAX_UPLOAD_MB environment variable.
export function getMaxUploadBytes(): number {
  const mb = Number(process.env.UP4EVER_MAX_UPLOAD_MB);
  if (Number.isFinite(mb) && mb > 0) {
    return Math.floor(mb * 1024 * 1024);
  }
  return 500 * 1024 * 1024; // 500 MB default
}

export function getMaxUploadMB(): number {
  return Math.round(getMaxUploadBytes() / (1024 * 1024));
}

interface UploadServerResponse {
  msg: string;
  status: number;
  result: string; // upload URL
  sess_id: string;
  utype: string;
  server_time: string;
}

interface UploadFileResponse {
  file_code: string;
  file_status: string;
}

interface FileInfoResponse {
  msg: string;
  status: number;
  result: Array<{
    filecode: string;
    name: string;
    size: number;
    uploaded: string;
    downloads: number;
    status: number;
  }>;
  server_time: string;
}

interface Up4EverError {
  msg: string;
  status: number;
}

function getApiKey(): string {
  const key = process.env.UP4EVER_API_KEY;
  if (!key) {
    throw new Error("UP4EVER_API_KEY is not configured in environment");
  }
  return key;
}

export function isFeatureEnabled(): boolean {
  return process.env.ENABLE_UP4EVER_UPLOAD === "true";
}

export interface UploadResult {
  fileCode: string;
  publicUrl: string;
  fileName: string;
  fileSize: number;
}

const UPLOAD_TIMEOUT_MS = 120_000; // 120 seconds

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return res;
  } catch (err: any) {
    if (err.name === "AbortError" || err.code === "ETIMEDOUT") {
      throw new Error(`Request timed out after ${timeoutMs / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function uploadFile(file: File): Promise<UploadResult> {
  if (!isFeatureEnabled()) {
    throw new Error("Up4ever upload is disabled. Set ENABLE_UP4EVER_UPLOAD=true to enable.");
  }

  // Validate file size before upload
  const maxBytes = getMaxUploadBytes();
  if (file.size > maxBytes) {
    const maxMB = getMaxUploadMB();
    throw new Error(`File size ${(file.size / (1024 * 1024)).toFixed(2)} MB exceeds the ${maxMB} MB limit for Free products.`);
  }

  const apiKey = getApiKey();

  // Step 1: Get upload server and session (with timeout)
  const serverRes = await fetchWithTimeout(
    `${UP4EVER_BASE_URL}/upload/server?key=${encodeURIComponent(apiKey)}`,
    { method: "GET", headers: { Accept: "application/json" } },
    UPLOAD_TIMEOUT_MS
  );

  if (!serverRes.ok) {
    const err = await serverRes.json().catch(() => ({ msg: "Unknown error" })) as Up4EverError;
    throw new Error(`Up4ever upload server error: ${err.msg || serverRes.statusText}`);
  }

  const serverData = await serverRes.json() as UploadServerResponse;
  if (serverData.status !== 200 || !serverData.result || !serverData.sess_id) {
    throw new Error(`Up4ever upload server invalid response: ${serverData.msg || "Missing upload URL or session ID"}`);
  }

  const { result: uploadUrl, sess_id, utype } = serverData;

  // Step 2: Upload file to the returned URL (with timeout)
  const formData = new FormData();
  formData.append("sess_id", sess_id);
  formData.append("utype", utype);
  formData.append("ajax", "1");
  formData.append("file_0", file);

  const uploadRes = await fetchWithTimeout(
    uploadUrl,
    { method: "POST", body: formData, headers: { Accept: "application/json" } },
    UPLOAD_TIMEOUT_MS
  );

  if (!uploadRes.ok) {
    throw new Error(`Up4ever file upload failed: ${uploadRes.statusText}`);
  }

  const uploadData = await uploadRes.json() as UploadFileResponse[];
  if (!Array.isArray(uploadData) || uploadData.length === 0) {
    throw new Error("Up4ever upload returned empty response");
  }

  const result = uploadData[0];
  if (result.file_status !== "OK" || !result.file_code) {
    throw new Error(`Up4ever upload failed: file_status=${result.file_status}, file_code=${result.file_code || "missing"}`);
  }

  const fileCode = result.file_code;
  const publicUrl = `https://www.up-4ever.net/${fileCode}`;

  return {
    fileCode,
    publicUrl,
    fileName: file.name,
    fileSize: file.size,
  };
}

export async function getFileInfo(fileCode: string): Promise<{ name: string; size: number; uploaded: string } | null> {
  if (!isFeatureEnabled()) {
    return null;
  }

  const apiKey = getApiKey();
  const res = await fetchWithTimeout(
    `${UP4EVER_BASE_URL}/file/info?key=${encodeURIComponent(apiKey)}&file_code=${encodeURIComponent(fileCode)}`,
    { method: "GET", headers: { Accept: "application/json" } },
    UPLOAD_TIMEOUT_MS
  );

  if (!res.ok) {
    return null;
  }

  const data = await res.json() as FileInfoResponse;
  if (data.status !== 200 || !data.result || data.result.length === 0) {
    return null;
  }

  const file = data.result[0];
  return {
    name: file.name,
    size: file.size,
    uploaded: file.uploaded,
  };
}

export function isUp4EverUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === "www.up-4ever.net" || u.hostname === "up-4ever.net";
  } catch {
    return false;
  }
}

export function extractFileCodeFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname !== "www.up-4ever.net" && u.hostname !== "up-4ever.net") {
      return null;
    }
    const parts = u.pathname.split("/").filter(Boolean);
    return parts[0] || null;
  } catch {
    return null;
  }
}