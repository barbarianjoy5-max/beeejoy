import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import { HeroMediaConfig, HeroMediaPosition } from "@/lib/types";

export const dynamic = "force-dynamic";

const SETTING_KEY = "homepage_hero_media";
const MAX_GIF_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB

const POSITIONS: HeroMediaPosition[] = [
  "top-left", "top-center", "top-right",
  "center-left", "center", "center-right",
  "bottom-left", "bottom-center", "bottom-right",
  "custom",
];

export const DEFAULT_HERO_MEDIA: HeroMediaConfig = {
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
};

function clampInt(value: any, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeConfig(input: any): HeroMediaConfig {
  const d = DEFAULT_HERO_MEDIA;
  const position = POSITIONS.includes(input?.position) ? input.position : d.position;
  return {
    enabled: Boolean(input?.enabled ?? d.enabled),
    type: input?.type === "gif" ? "gif" : "video",
    media_url: typeof input?.media_url === "string" && input.media_url ? input.media_url : null,
    storage_path: typeof input?.storage_path === "string" && input.storage_path ? input.storage_path : null,
    position,
    offset_x: clampInt(input?.offset_x, 0, 100, d.offset_x),
    offset_y: clampInt(input?.offset_y, 0, 100, d.offset_y),
    desktop_width: clampInt(input?.desktop_width, 0, 2000, d.desktop_width),
    desktop_height: clampInt(input?.desktop_height, 0, 2000, d.desktop_height),
    mobile_width: clampInt(input?.mobile_width, 0, 2000, d.mobile_width),
    mobile_height: clampInt(input?.mobile_height, 0, 2000, d.mobile_height),
    show_on_desktop: input?.show_on_desktop !== false,
    show_on_mobile: input?.show_on_mobile !== false,
    updated_at: typeof input?.updated_at === "string" ? input.updated_at : undefined,
  };
}

export async function GET(req: NextRequest) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json(
        { error: "Access denied. Admin authorization required." },
        { status: 403 }
      );
    }

    const { data, error } = await admin.adminDb.database
      .from("site_settings")
      .select("value, updated_at")
      .eq("key", SETTING_KEY)
      .maybeSingle();

    if (error) {
      const isMissingTable =
        error.message?.includes("does not exist") || (error as any).code === "42P01";
      return NextResponse.json({
        media: null,
        tableExists: !isMissingTable,
        message: isMissingTable
          ? "Database table 'site_settings' has not been created yet."
          : error.message,
      });
    }

    const config = (data?.value as HeroMediaConfig) || null;
    return NextResponse.json({
      media: config ? normalizeConfig(config) : { ...DEFAULT_HERO_MEDIA, updated_at: null },
      tableExists: true,
    });
  } catch (err: any) {
    console.error("Admin hero media GET error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json(
        { error: "Access denied. Admin authorization required." },
        { status: 403 }
      );
    }

    const { data: existingRow, error: checkErr } = await admin.adminDb.database
      .from("site_settings")
      .select("value")
      .eq("key", SETTING_KEY)
      .maybeSingle();

    if (checkErr && (checkErr.message?.includes("does not exist") || (checkErr as any).code === "42P01")) {
      return NextResponse.json(
        {
          error:
            "Database table 'site_settings' does not exist yet. Please approve and apply the migration first.",
          tableExists: false,
        },
        { status: 400 }
      );
    }

    const currentConfig: HeroMediaConfig = normalizeConfig(existingRow?.value || DEFAULT_HERO_MEDIA);
    const contentType = req.headers.get("content-type") || "";

    const upsertConfig = async (config: HeroMediaConfig) => {
      const { error } = await admin.adminDb.database
        .from("site_settings")
        .upsert(
          [{ key: SETTING_KEY, value: config, updated_at: new Date().toISOString() }],
          { onConflict: "key" }
        );
      return error;
    };

    // ---- Case 1: File upload (GIF / MP4 / WebM) ----
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("media") as File | null;

      if (!file) {
        return NextResponse.json({ error: "No media file provided" }, { status: 400 });
      }

      const fileName = file.name.toLowerCase();
      const isGif = file.type.toLowerCase() === "image/gif" && fileName.endsWith(".gif");
      const isMp4 = file.type.toLowerCase() === "video/mp4" && fileName.endsWith(".mp4");
      const isWebm = file.type.toLowerCase() === "video/webm" && fileName.endsWith(".webm");

      if (!isGif && !isMp4 && !isWebm) {
        return NextResponse.json(
          { error: "Invalid file. Only GIF, MP4 and WebM files are allowed." },
          { status: 400 }
        );
      }

      const maxSize = isGif ? MAX_GIF_SIZE : MAX_VIDEO_SIZE;
      const maxLabel = isGif ? "10MB" : "50MB";
      if (file.size > maxSize) {
        return NextResponse.json(
          { error: `File exceeds the ${maxLabel} limit.` },
          { status: 400 }
        );
      }

      const ext = isGif ? "gif" : isWebm ? "webm" : "mp4";
      const newStoragePath = `hero-media/hero-media-${Date.now()}.${ext}`;

      const { error: uploadErr } = await admin.adminDb.storage
        .from("public-assets")
        .upload(newStoragePath, file);

      if (uploadErr) {
        console.error("Hero media upload error:", uploadErr);
        return NextResponse.json(
          { error: `Media upload failed: ${uploadErr.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = admin.adminDb.storage
        .from("public-assets")
        .getPublicUrl(newStoragePath);

      const newMediaUrl = urlData?.publicUrl || null;
      const oldStoragePath = currentConfig.storage_path;

      const updatedConfig: HeroMediaConfig = {
        ...currentConfig,
        enabled: true,
        type: isGif ? "gif" : "video",
        media_url: newMediaUrl,
        storage_path: newStoragePath,
        updated_at: new Date().toISOString(),
      };

      const saveErr = await upsertConfig(updatedConfig);
      if (saveErr) {
        console.error("Hero media setting save error:", saveErr);
        await admin.adminDb.storage.from("public-assets").remove([newStoragePath]).catch(() => {});
        return NextResponse.json(
          { error: `Failed to save hero media settings: ${saveErr.message}` },
          { status: 500 }
        );
      }

      if (oldStoragePath && oldStoragePath !== newStoragePath) {
        await admin.adminDb.storage
          .from("public-assets")
          .remove([oldStoragePath])
          .catch((e: any) => console.warn("Old hero media cleanup warning:", e));
      }

      return NextResponse.json({
        success: true,
        message: "Hero media uploaded and enabled successfully",
        media: updatedConfig,
      });
    }

    // ---- Case 2: JSON actions ----
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "save") {
      const draft = body?.media;
      if (!draft || typeof draft !== "object") {
        return NextResponse.json({ error: "Invalid payload. Expected a 'media' object." }, { status: 400 });
      }
      if (draft.enabled && !currentConfig.media_url && !draft.media_url) {
        return NextResponse.json(
          { error: "Cannot enable hero media without an uploaded file." },
          { status: 400 }
        );
      }
      const updatedConfig: HeroMediaConfig = {
        ...normalizeConfig(draft),
        // Never allow the client to forge media_url/storage_path via save.
        media_url: currentConfig.media_url,
        storage_path: currentConfig.storage_path,
        type: currentConfig.type,
        updated_at: new Date().toISOString(),
      };
      const saveErr = await upsertConfig(updatedConfig);
      if (saveErr) {
        return NextResponse.json(
          { error: `Failed to save hero media settings: ${saveErr.message}` },
          { status: 500 }
        );
      }
      return NextResponse.json({
        success: true,
        message: "Hero media settings saved",
        media: updatedConfig,
      });
    }

    if (action === "toggle") {
      const isEnabled = Boolean(body?.enabled);
      if (isEnabled && !currentConfig.media_url) {
        return NextResponse.json(
          { error: "Cannot enable hero media without an uploaded file." },
          { status: 400 }
        );
      }
      const updatedConfig: HeroMediaConfig = {
        ...currentConfig,
        enabled: isEnabled,
        updated_at: new Date().toISOString(),
      };
      const saveErr = await upsertConfig(updatedConfig);
      if (saveErr) {
        return NextResponse.json(
          { error: `Failed to update toggle: ${saveErr.message}` },
          { status: 500 }
        );
      }
      return NextResponse.json({
        success: true,
        message: `Hero media ${isEnabled ? "enabled" : "disabled"}`,
        media: updatedConfig,
      });
    }

    if (action === "remove") {
      const oldStoragePath = currentConfig.storage_path;
      const updatedConfig: HeroMediaConfig = {
        ...DEFAULT_HERO_MEDIA,
        updated_at: new Date().toISOString(),
      };
      const saveErr = await upsertConfig(updatedConfig);
      if (saveErr) {
        return NextResponse.json(
          { error: `Failed to remove hero media: ${saveErr.message}` },
          { status: 500 }
        );
      }
      if (oldStoragePath) {
        await admin.adminDb.storage
          .from("public-assets")
          .remove([oldStoragePath])
          .catch((e: any) => console.warn("Removed hero media cleanup warning:", e));
      }
      return NextResponse.json({
        success: true,
        message: "Hero media removed",
        media: updatedConfig,
      });
    }

    return NextResponse.json({ error: "Invalid action requested" }, { status: 400 });
  } catch (err: any) {
    console.error("Admin hero media POST error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
