// Read-only diagnostic probe for the Hero Section animation asset.
// Prints the stored site_settings config, the resolved public URL, and the
// storage listing for the animations folder. Nothing is modified.
import { createClient } from "@insforge/sdk";

const BASE = "https://js5krty8.ap-southeast.insforge.app";
const KEY = "ik_a9d29280b2f290ca4a5a39f540c254f3";

const client = createClient({ baseUrl: BASE, anonKey: KEY });

const dump = (label, v) => {
  console.log(`\n===== ${label} =====`);
  console.log(JSON.stringify(v, null, 2));
};

const { data, error } = await client.database
  .from("site_settings")
  .select("key, value, updated_at")
  .eq("key", "homepage_hero_animation")
  .maybeSingle();

dump("site_settings.homepage_hero_animation", { error, data });

const cfg = data?.value || {};
if (cfg.storage_path) {
  const { data: pub, error: pubErr } = await client.storage
    .from("public-assets")
    .getPublicUrl(cfg.storage_path);
  dump("getPublicUrl", { error: pubErr, data: pub });

  const { data: listData, error: listErr } = await client.storage
    .from("public-assets")
    .list("animations");
  dump("storage.list('animations')", { error: listErr, data: listData });
}
