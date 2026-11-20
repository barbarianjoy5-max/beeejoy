import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import { VisorVideoConfig, VisorRegion } from "@/lib/types";

export const dynamic = "force-dynamic";

const SETTING_KEY = "homepage_visor_video";
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB
const ALLOWED_MIME_TYPES = ["video/mp4", "video/webm"];
const ALLOWED_EXTENSIONS = [".mp4", ".webm"];

/** Default visor region: fractions of the mascot frame (tuned for the cyber-bee video). */
export const DEFAULT_VISOR_REGION: VisorRegion = {
  x: 0.40,
  y: 0.34,
  w: 0.20,
  h: 0.13,
  radius: 0.35,
};

function normalizeRegion(input: any): VisorRegion {
  const n = (v: any, fallback: number, min: number, max: number) => {
    const num = Number(v);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  };
  return {
    x: n(input?.x, DEFAULT_VISOR_REGION.x, 0, 0.95),
    y: n(input?.y, DEFAULT_VISOR_REGION.y, 0, 0.95),
    w: n(input?.w, DEFAULT_VISOR_REGION.w, 0.02, 1),
    h: n(input?.h, DEFAULT_VISOR_REGION.h, 0.02, 1),
    radius: n(input?.radius, DEFAULT_VISOR_REGION.radius ?? 0.35, 0, 0.5),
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
        error.message?.includes("does not exist") ||
        (error as any).code === "42P01";
      return NextResponse.json({
        visor: null,
        tableExists: !isMissingTable,
        message: isMissingTable
          ? "Database table 'site_settings' has not been created yet."
          : error.message,
      });
    }

    const config = (data?.value as VisorVideoConfig) || null;

    return NextResponse.json({
      visor: config
        ? { ...config, region: normalizeRegion(config.region) }
        : {
            enabled: false,
            video_url: null,
            storage_path: null,
            region: DEFAULT_VISOR_REGION,
            updated_at: null,
          },
      tableExists: true,
    });
  } catch (err: any) {
    console.error("Admin visor video GET error:", err);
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

    const currentConfig: VisorVideoConfig = (existingRow?.value as VisorVideoConfig) || {
      enabled: false,
      video_url: null,
      storage_path: null,
      region: DEFAULT_VISOR_REGION,
    };

    const contentType = req.headers.get("content-type") || "";

    // Case 1: File Upload (Multipart Form Data)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("video") as File | null;

      if (!file) {
        return NextResponse.json({ error: "No video file provided" }, { status: 400 });
      }

      if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
        return NextResponse.json(
          { error: "Invalid video format. Only MP4 and WebM videos are allowed." },
          { status: 400 }
        );
      }

      const fileName = file.name.toLowerCase();
      const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => fileName.endsWith(ext));
      if (!hasValidExt) {
        return NextResponse.json(
          { error: "Invalid file extension. Please upload a .mp4 or .webm file." },
          { status: 400 }
        );
      }

      if (file.size > MAX_VIDEO_SIZE) {
        return NextResponse.json(
          { error: "Video file exceeds the 50MB limit." },
          { status: 400 }
        );
      }

      const ext = fileName.endsWith(".webm") ? "webm" : "mp4";
      const newStoragePath = `animations/visor-content-${Date.now()}.${ext}`;

      const { error: uploadErr } = await admin.adminDb.storage
        .from("public-assets")
        .upload(newStoragePath, file);

      if (uploadErr) {
        console.error("Visor video upload error:", uploadErr);
        return NextResponse.json(
          { error: `Video upload failed: ${uploadErr.message}` },
          { status: 500 }
        );
      }

      const { data: urlData } = admin.adminDb.storage
        .from("public-assets")
        .getPublicUrl(newStoragePath);

      const newVideoUrl = urlData?.publicUrl || null;
      const oldStoragePath = currentConfig.storage_path;

      const updatedConfig: VisorVideoConfig = {
        enabled: true,
        video_url: newVideoUrl,
        storage_path: newStoragePath,
        region: normalizeRegion(currentConfig.region),
        updated_at: new Date().toISOString(),
      };

      const { error: saveErr } = await admin.adminDb.database
        .from("site_settings")
        .upsert(
          [
            {
              key: SETTING_KEY,
              value: updatedConfig,
              updated_at: new Date().toISOString(),
            },
          ],
          { onConflict: "key" }
        );

      if (saveErr) {
        console.error("Visor video setting save error:", saveErr);
        await admin.adminDb.storage.from("public-assets").remove([newStoragePath]).catch(() => {});
        return NextResponse.json(
          { error: `Failed to save visor settings: ${saveErr.message}` },
          { status: 500 }
        );
      }

      if (oldStoragePath && oldStoragePath !== newStoragePath) {
        await admin.adminDb.storage
          .from("public-assets")
          .remove([oldStoragePath])
          .catch((e: any) => console.warn("Old visor video cleanup warning:", e));
      }

      return NextResponse.json({
        success: true,
        message: "VR visor video uploaded and enabled successfully",
        visor: updatedConfig,
      });
    }

    // Case 2: JSON Payload (toggle / remove / region update)
    const body = await req.json();
    const action = body.action;

    if (action === "toggle") {
      const isEnabled = Boolean(body.enabled);
      if (!currentConfig.video_url && isEnabled) {
        return NextResponse.json(
          { error: "Cannot enable visor video without an uploaded video." },
          { status: 400 }
        );
      }

      const updatedConfig: VisorVideoConfig = {
        ...currentConfig,
        enabled: isEnabled,
        region: normalizeRegion(body.region ?? currentConfig.region),
        updated_at: new Date().toISOString(),
      };

      const { error: saveErr } = await admin.adminDb.database
        .from("site_settings")
        .upsert(
          [
            {
              key: SETTING_KEY,
              value: updatedConfig,
              updated_at: new Date().toISOString(),
            },
          ],
          { onConflict: "key" }
        );

      if (saveErr) {
        return NextResponse.json(
          { error: `Failed to update toggle: ${saveErr.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `VR visor video ${isEnabled ? "enabled" : "disabled"}`,
        visor: updatedConfig,
      });
    }

    if (action === "region") {
      const updatedConfig: VisorVideoConfig = {
        ...currentConfig,
        region: normalizeRegion(body.region),
        updated_at: new Date().toISOString(),
      };

      const { error: saveErr } = await admin.adminDb.database
        .from("site_settings")
        .upsert(
          [
            {
              key: SETTING_KEY,
              value: updatedConfig,
              updated_at: new Date().toISOString(),
            },
          ],
          { onConflict: "key" }
        );

      if (saveErr) {
        return NextResponse.json(
          { error: `Failed to update visor region: ${saveErr.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Visor region updated",
        visor: updatedConfig,
      });
    }

    if (action === "remove") {
      const oldStoragePath = currentConfig.storage_path;

      const updatedConfig: VisorVideoConfig = {
        enabled: false,
        video_url: null,
        storage_path: null,
        region: normalizeRegion(currentConfig.region),
        updated_at: new Date().toISOString(),
      };

      const { error: saveErr } = await admin.adminDb.database
        .from("site_settings")
        .upsert(
          [
            {
              key: SETTING_KEY,
              value: updatedConfig,
              updated_at: new Date().toISOString(),
            },
          ],
          { onConflict: "key" }
        );

      if (saveErr) {
        return NextResponse.json(
          { error: `Failed to remove visor video: ${saveErr.message}` },
          { status: 500 }
        );
      }

      if (oldStoragePath) {
        await admin.adminDb.storage
          .from("public-assets")
          .remove([oldStoragePath])
          .catch((e: any) => console.warn("Removed visor video cleanup warning:", e));
      }

      return NextResponse.json({
        success: true,
        message: "VR visor video removed",
        visor: updatedConfig,
      });
    }

    return NextResponse.json({ error: "Invalid action requested" }, { status: 400 });
  } catch (err: any) {
    console.error("Admin visor video POST error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
