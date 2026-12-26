import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import { DownloadSourceStatus, DOWNLOAD_PROVIDERS } from "@/lib/types";
import { validateDownloadSourceUrls } from "@/lib/download/source-validation";

export const dynamic = "force-dynamic";

function normalizeSourceMetadata(provider: string, body: any) {
  const rawConfig = body.config && typeof body.config === "object" ? { ...body.config } : {};

  if (provider === "supabase_storage") {
    if (!rawConfig.bucket || typeof rawConfig.bucket !== "string" || !rawConfig.bucket.trim()) {
      rawConfig.bucket = "software-packages";
    } else {
      rawConfig.bucket = rawConfig.bucket.trim();
    }
    if (typeof rawConfig.path === "string") {
      rawConfig.path = rawConfig.path.trim();
    }
  }

  const fileName =
    (typeof body.file_name === "string" && body.file_name.trim()) ||
    (typeof rawConfig.file_name === "string" && rawConfig.file_name.trim()) ||
    (typeof rawConfig.path === "string" && rawConfig.path.trim()
      ? rawConfig.path.trim().split("/").pop() || null
      : null);

  const rawSize = body.file_size_bytes ?? rawConfig.file_size_bytes;
  const parsedSize = rawSize !== undefined && rawSize !== null && rawSize !== "" ? Number(rawSize) : null;
  const fileSizeBytes = parsedSize !== null && Number.isFinite(parsedSize) && parsedSize >= 0 ? Math.round(parsedSize) : null;

  return { config: rawConfig, fileName, fileSizeBytes };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId } = await params;

    const { data: product, error: productError } = await auth.adminDb.database
      .from("products")
      .select("id")
      .eq("id", productId)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const { data: sources, error } = await auth.adminDb.database
      .from("product_download_sources")
      .select("*")
      .eq("product_id", productId)
      .order("priority", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ sources: sources || [] });
  } catch (err: any) {
    console.error("Error fetching download sources:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId } = await params;
    const body = await request.json();

    const { data: product, error: productError } = await auth.adminDb.database
      .from("products")
      .select("id")
      .eq("id", productId)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const { provider, display_name, priority, is_primary, direct_download_url, checksum_sha256 } = body;

    if (!provider || !DOWNLOAD_PROVIDERS.includes(provider)) {
      return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
    }

    if (!display_name || !display_name.trim()) {
      return NextResponse.json({ error: "Display name is required" }, { status: 400 });
    }

    const urlCheck = validateDownloadSourceUrls({ config: body.config, direct_download_url });
    if (!urlCheck.ok) {
      return NextResponse.json({ error: urlCheck.error }, { status: 400 });
    }

    const { config, fileName, fileSizeBytes } = normalizeSourceMetadata(provider, {
      ...body,
      config: urlCheck.config,
    });

    if (provider === "supabase_storage" && !config.path) {
      return NextResponse.json(
        { error: "Supabase Storage requires a file path (or upload a file first)." },
        { status: 400 }
      );
    }

    if (is_primary) {
      await auth.adminDb.database
        .from("product_download_sources")
        .update({ is_primary: false })
        .eq("product_id", productId)
        .eq("is_primary", true);
    }

    const { data: source, error } = await auth.adminDb.database
      .from("product_download_sources")
      .insert([
        {
          product_id: productId,
          provider,
          display_name: display_name.trim(),
          priority: Number(priority) || 100,
          is_primary: Boolean(is_primary),
          status: "active" as DownloadSourceStatus,
          config,
          direct_download_url: urlCheck.directDownloadUrl,
          file_name: fileName,
          file_size_bytes: fileSizeBytes,
          checksum_sha256: checksum_sha256 || null,
        },
      ])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ source, message: "Download source added successfully!" });
  } catch (err: any) {
    console.error("Error creating download source:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
