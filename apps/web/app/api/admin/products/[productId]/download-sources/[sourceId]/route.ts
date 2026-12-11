import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import { DOWNLOAD_PROVIDERS, DOWNLOAD_SOURCE_STATUSES } from "@/lib/types";
import { validateDownloadSourceUrls } from "@/lib/download/source-validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string; sourceId: string }> }
) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId, sourceId } = await params;
    const body = await request.json();

    const { data: source, error: sourceError } = await auth.adminDb.database
      .from("product_download_sources")
      .select("*")
      .eq("id", sourceId)
      .eq("product_id", productId)
      .single();

    if (sourceError || !source) {
      return NextResponse.json({ error: "Download source not found" }, { status: 404 });
    }

    if (body.provider && !DOWNLOAD_PROVIDERS.includes(body.provider)) {
      return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
    }

    if (body.status && !DOWNLOAD_SOURCE_STATUSES.includes(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    if (body.is_primary === true) {
      await auth.adminDb.database
        .from("product_download_sources")
        .update({ is_primary: false })
        .eq("product_id", productId)
        .eq("is_primary", true)
        .neq("id", sourceId);
    }

    const effectiveProvider = body.provider || source.provider;
    const updateData: Record<string, any> = { updated_at: new Date().toISOString() };

    // URL-shaped fields must stay public HTTPS URLs (no credentials, no private
    // hosts) before anything is written.
    const urlCheck = validateDownloadSourceUrls({
      config: body.config,
      direct_download_url: body.direct_download_url,
    });
    if (!urlCheck.ok) {
      return NextResponse.json({ error: urlCheck.error }, { status: 400 });
    }

    if (body.provider !== undefined) updateData.provider = body.provider;
    if (body.display_name !== undefined) updateData.display_name = body.display_name.trim();
    if (body.priority !== undefined) updateData.priority = Number(body.priority);
    if (body.is_primary !== undefined) updateData.is_primary = Boolean(body.is_primary);
    if (body.status !== undefined) updateData.status = body.status;

    if (body.config !== undefined && typeof body.config === "object") {
      const nextConfig = { ...urlCheck.config };
      if (effectiveProvider === "insforge_storage") {
        nextConfig.bucket = (typeof nextConfig.bucket === "string" && nextConfig.bucket.trim()) || "software-packages";
      }
      updateData.config = nextConfig;
      if (body.file_name === undefined && typeof nextConfig.file_name === "string" && nextConfig.file_name.trim()) {
        updateData.file_name = nextConfig.file_name.trim();
      } else if (body.file_name === undefined && typeof nextConfig.path === "string" && nextConfig.path.trim()) {
        updateData.file_name = nextConfig.path.trim().split("/").pop() || null;
      }
      if (body.file_size_bytes === undefined && nextConfig.file_size_bytes !== undefined) {
        const parsed = Number(nextConfig.file_size_bytes);
        if (Number.isFinite(parsed) && parsed >= 0) updateData.file_size_bytes = Math.round(parsed);
      }
    }

    if (body.direct_download_url !== undefined) updateData.direct_download_url = urlCheck.directDownloadUrl;
    if (body.file_name !== undefined) updateData.file_name = body.file_name;
    if (body.file_size_bytes !== undefined) updateData.file_size_bytes = body.file_size_bytes;
    if (body.checksum_sha256 !== undefined) updateData.checksum_sha256 = body.checksum_sha256;
    if (body.error_message !== undefined) updateData.error_message = body.error_message;

    const { data: updatedSource, error } = await auth.adminDb.database
      .from("product_download_sources")
      .update(updateData)
      .eq("id", sourceId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ source: updatedSource, message: "Download source updated successfully!" });
  } catch (err: any) {
    console.error("Error updating download source:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string; sourceId: string }> }
) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { productId, sourceId } = await params;

    const { data: source, error: sourceError } = await auth.adminDb.database
      .from("product_download_sources")
      .select("id")
      .eq("id", sourceId)
      .eq("product_id", productId)
      .single();

    if (sourceError || !source) {
      return NextResponse.json({ error: "Download source not found" }, { status: 404 });
    }

    const { error } = await auth.adminDb.database
      .from("product_download_sources")
      .delete()
      .eq("id", sourceId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message: "Download source deleted successfully!" });
  } catch (err: any) {
    console.error("Error deleting download source:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
