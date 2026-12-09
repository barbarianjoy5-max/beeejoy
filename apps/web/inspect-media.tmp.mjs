import { createClient } from "@insforge/sdk";
import fs from "node:fs";

const env = {};
fs.readFileSync(".env.local", "utf8").split(/\r?\n/).forEach(l => {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^"|"$/g, "");
});

const client = createClient({ baseUrl: env.NEXT_PUBLIC_INSFORGE_URL, anonKey: env.INSFORGE_API_KEY });

async function check() {
  const { data, error } = await client.database
    .from("site_settings")
    .select("*")
    .eq("key", "homepage_hero_media")
    .maybeSingle();

  console.log("DATABASE ERROR:", error);
  console.log("DATABASE ROW:", JSON.stringify(data, null, 2));

  if (data?.value?.media_url) {
    const url = data.value.media_url;
    console.log("FETCHING URL:", url);
    try {
      const res = await fetch(url);
      console.log("URL STATUS:", res.status);
      console.log("URL CONTENT-TYPE:", res.headers.get("content-type"));
      console.log("URL CONTENT-LENGTH:", res.headers.get("content-length"));
    } catch (e) {
      console.log("FETCH ERROR:", e.message);
    }
  }

  // Also list files in public-assets under hero-media
  const bucket = client.storage.from("public-assets");
  const { data: listData, error: listError } = await bucket.list({ prefix: "hero-media/", limit: 100 });
  console.log("STORAGE LIST ERROR:", listError);
  console.log("STORAGE OBJECTS:", JSON.stringify(listData, null, 2));
}

check();
