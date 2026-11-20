import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/insforge-server";
import { HeroMediaConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

/**
 * Public Hero GIF/Video media config. Returns null whenever the media is
 * disabled, missing a URL, or the setting cannot be read — the homepage then
 * renders the original hero unchanged.
 */
export async function GET() {
  try {
    const adminDb = getAdminClient();
    const { data, error } = await adminDb.database
      .from("site_settings")
      .select("value")
      .eq("key", "homepage_hero_media")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ media: null }, { headers: NO_STORE });
    }

    const config = data.value as HeroMediaConfig | null;
    if (!config || !config.enabled || !config.media_url) {
      return NextResponse.json({ media: null }, { headers: NO_STORE });
    }

    return NextResponse.json(
      {
        media: {
          enabled: true,
          type: config.type === "gif" ? "gif" : "video",
          media_url: config.media_url,
          position: config.position || "bottom-right",
          offset_x: Number(config.offset_x) || 50,
          offset_y: Number(config.offset_y) || 50,
          desktop_width: Number(config.desktop_width) || 0,
          desktop_height: Number(config.desktop_height) || 0,
          mobile_width: Number(config.mobile_width) || 0,
          mobile_height: Number(config.mobile_height) || 0,
          show_on_desktop: config.show_on_desktop !== false,
          show_on_mobile: config.show_on_mobile !== false,
        },
      },
      { headers: NO_STORE }
    );
  } catch (err: any) {
    console.warn("Site hero media query warning:", err);
    return NextResponse.json({ media: null }, { headers: NO_STORE });
  }
}
