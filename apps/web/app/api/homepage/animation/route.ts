import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/insforge-server";
import { HomepageAnimationConfig, VisorVideoConfig, VisorRegion } from "@/lib/types";

export const dynamic = "force-dynamic";

const DEFAULT_VISOR_REGION: VisorRegion = {
  x: 0.4,
  y: 0.34,
  w: 0.2,
  h: 0.13,
  radius: 0.35,
};

export async function GET() {
  try {
    const adminDb = getAdminClient();
    const [animRes, visorRes] = await Promise.all([
      adminDb.database
        .from("site_settings")
        .select("value")
        .eq("key", "homepage_hero_animation")
        .maybeSingle(),
      adminDb.database
        .from("site_settings")
        .select("value")
        .eq("key", "homepage_visor_video")
        .maybeSingle(),
    ]);

    const config = (animRes.data?.value as HomepageAnimationConfig) || null;
    const visorConfig = (visorRes.data?.value as VisorVideoConfig) || null;

    const animation =
      config && config.enabled && config.video_url
        ? { enabled: true, video_url: config.video_url }
        : null;

    const visor =
      visorConfig && visorConfig.enabled && visorConfig.video_url
        ? {
            enabled: true,
            video_url: visorConfig.video_url,
            region: visorConfig.region || DEFAULT_VISOR_REGION,
          }
        : null;

    return NextResponse.json({
      animation,
      enabled: Boolean(animation),
      visor,
    });
  } catch (err: any) {
    console.warn("Homepage animation query warning:", err);
    return NextResponse.json({
      animation: null,
      enabled: false,
      visor: null,
    });
  }
}
