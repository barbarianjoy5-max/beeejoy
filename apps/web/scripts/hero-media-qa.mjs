// Temporary QA script for Hero GIF/Video media InsForge integration.
// Does NOT print secrets. Run from apps/web: node scripts/hero-media-qa.mjs
import { createClient, createAdminClient } from "@insforge/sdk";
import fs from "node:fs";
import path from "node:path";

const ENV_PATH = path.resolve(process.cwd(), ".env.local");
const ASSET_DIR = path.resolve(process.cwd(), "qa-assets");
const SETTING_KEY = "homepage_hero_media";

function loadEnv(file) {
  const env = {};
  if (!fs.existsSync(file)) return env;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return env;
}

const env = loadEnv(ENV_PATH);
const baseUrl = env.NEXT_PUBLIC_INSFORGE_URL;
const apiKey = env.INSFORGE_API_KEY;

if (!baseUrl || !apiKey) {
  console.error("FAIL: NEXT_PUBLIC_INSFORGE_URL or INSFORGE_API_KEY missing from .env.local");
  process.exit(1);
}

// Mimic app/lib/insforge-server.ts getAdminClient()
const client = createClient({ baseUrl, anonKey: apiKey });
const bucket = client.storage.from("public-assets");

function log(step, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} | ${step}${detail ? ` | ${detail}` : ""}`);
}

async function uploadFile(localPath, storagePath, mime) {
  const buf = fs.readFileSync(localPath);
  const blob = new Blob([buf], { type: mime });
  const { data, error } = await bucket.upload(storagePath, blob);
  if (error) throw new Error(`upload ${storagePath}: ${error.message}`);
  return data;
}

async function getPublicUrl(storagePath) {
  const { data, error } = bucket.getPublicUrl(storagePath);
  if (error) throw new Error(`getPublicUrl ${storagePath}: ${error.message}`);
  return data.publicUrl;
}

async function fetchStatus(url) {
  const res = await fetch(url, { method: "GET" });
  return res.status;
}

async function upsertSetting(config) {
  const { error } = await client.database
    .from("site_settings")
    .upsert([{ key: SETTING_KEY, value: config, updated_at: new Date().toISOString() }], { onConflict: "key" });
  if (error) throw new Error(`upsert site_settings: ${error.message}`);
}

async function readSetting() {
  const { data, error } = await client.database
    .from("site_settings")
    .select("value, updated_at")
    .eq("key", SETTING_KEY)
    .maybeSingle();
  if (error) throw new Error(`read site_settings: ${error.message}`);
  return data;
}

async function deleteObjects(paths) {
  if (!paths.length) return;
  const { error } = await bucket.remove(paths);
  if (error) throw new Error(`remove ${paths.join(",")}: ${error.message}`);
}

async function listHeroMedia() {
  const { data, error } = await bucket.list({ prefix: "hero-media/", limit: 100 });
  if (error) throw new Error(`list hero-media: ${error.message}`);
  return data?.objects || data || [];
}

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  log(name, ok, detail);
}

try {
  // 0. Sanity: can we query site_settings?
  try {
    const row = await readSetting();
    record("site_settings readable", true, row ? "row exists" : "no row yet");
  } catch (e) {
    record("site_settings readable", false, e.message);
    throw e;
  }

  // 1. Upload GIF
  const gifPath = "hero-media/qa-test.gif";
  const gifLocal = path.join(ASSET_DIR, "test.gif");
  await uploadFile(gifLocal, gifPath, "image/gif");
  const gifUrl = await getPublicUrl(gifPath);
  const gifStatus = await fetchStatus(gifUrl);
  record("GIF upload + public URL", gifStatus === 200, `status=${gifStatus} url=${gifUrl}`);

  // 2. Save config to site_settings
  const gifConfig = {
    enabled: true,
    type: "gif",
    media_url: gifUrl,
    storage_path: gifPath,
    position: "bottom-right",
    offset_x: 50,
    offset_y: 50,
    desktop_width: 320,
    desktop_height: 0,
    mobile_width: 200,
    mobile_height: 0,
    show_on_desktop: true,
    show_on_mobile: true,
    updated_at: new Date().toISOString(),
  };
  await upsertSetting(gifConfig);
  const saved = await readSetting();
  record("site_settings upsert/read", saved?.value?.media_url === gifUrl, `key=${SETTING_KEY}`);

  // 3. Replace with MP4 (simulate route replace: upload new, delete old)
  const mp4Path = "hero-media/qa-test.mp4";
  const mp4Local = path.join(ASSET_DIR, "test.mp4");
  await uploadFile(mp4Local, mp4Path, "video/mp4");
  const mp4Url = await getPublicUrl(mp4Path);
  const mp4Status = await fetchStatus(mp4Url);
  record("MP4 upload + public URL", mp4Status === 200, `status=${mp4Status}`);

  const mp4Config = { ...gifConfig, type: "video", media_url: mp4Url, storage_path: mp4Path, updated_at: new Date().toISOString() };
  await upsertSetting(mp4Config);
  await deleteObjects([gifPath]); // route deletes old after successful save
  const afterReplace = await readSetting();
  record("replace config persisted", afterReplace?.value?.storage_path === mp4Path);

  // 4. Check old GIF deleted
  const listAfterReplace = await listHeroMedia();
  const gifStillThere = JSON.stringify(listAfterReplace).includes("qa-test.gif");
  record("old GIF deleted after replace", !gifStillThere, `objects=${listAfterReplace.length}`);

  // 5. Replace with WebM
  const webmPath = "hero-media/qa-test.webm";
  const webmLocal = path.join(ASSET_DIR, "test.webm");
  await uploadFile(webmLocal, webmPath, "video/webm");
  const webmUrl = await getPublicUrl(webmPath);
  const webmStatus = await fetchStatus(webmUrl);
  record("WebM upload + public URL", webmStatus === 200, `status=${webmStatus}`);

  const webmConfig = { ...mp4Config, media_url: webmUrl, storage_path: webmPath, updated_at: new Date().toISOString() };
  await upsertSetting(webmConfig);
  await deleteObjects([mp4Path]);
  const afterWebm = await readSetting();
  record("WebM replace persisted", afterWebm?.value?.storage_path === webmPath);

  // 6. Toggle disable
  const disabledConfig = { ...webmConfig, enabled: false, updated_at: new Date().toISOString() };
  await upsertSetting(disabledConfig);
  const disabledRow = await readSetting();
  record("disable persisted", disabledRow?.value?.enabled === false);

  // 7. Remove: reset to defaults and delete file
  const defaultConfig = {
    enabled: false,
    type: "video",
    media_url: null,
    storage_path: null,
    position: "bottom-right",
    offset_x: 50,
    offset_y: 50,
    desktop_width: 320,
    desktop_height: 0,
    mobile_width: 200,
    mobile_height: 0,
    show_on_desktop: true,
    show_on_mobile: true,
    updated_at: new Date().toISOString(),
  };
  await upsertSetting(defaultConfig);
  await deleteObjects([webmPath]);
  const removedRow = await readSetting();
  record("remove persisted", removedRow?.value?.media_url === null && removedRow?.value?.storage_path === null);

  const finalList = await listHeroMedia();
  const leftover = finalList.filter((o) => (o.name || o.key || "").includes("qa-test"));
  record("no leftover QA files", leftover.length === 0, `leftover=${leftover.length}`);
} catch (err) {
  console.error("QA script error:", err);
  process.exitCode = 1;
}

const failed = results.filter((r) => !r.ok);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log("Failed:", failed.map((f) => f.name).join(", "));
  process.exitCode = 1;
}
