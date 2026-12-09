import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/insforge-server";
import { validateUp4EverUrl } from "@/lib/external-download";
import { DownloadProvider } from "@/lib/types";

interface RouteParams {
  params: Promise<{ slug: string }>;
}

async function getDownloadUrlForSource(adminDb: any, source: any): Promise<string | null> {
  const config = source.config || {};
  const provider = source.provider as DownloadProvider;

  try {
    switch (provider) {
      case "insforge_storage": {
        const { bucket, path } = config;
        if (!bucket || !path) return null;
        const { data, error } = await adminDb.storage.from(bucket).createSignedUrl(path, 60);
        if (error || !data?.signedUrl) return null;
        return data.signedUrl;
      }

      case "vercel_blob": {
        const { blob_url } = config;
        if (!blob_url) return null;
        return blob_url;
      }

      case "google_drive": {
        const { file_id } = config;
        if (!file_id) return null;
        return `https://drive.google.com/uc?export=download&id=${file_id}`;
      }

      case "mega": {
        const { file_id, file_key } = config;
        if (!file_id || !file_key) return null;
        return `https://mega.nz/file/${file_id}#${file_key}`;
      }

      case "pixeldrain": {
        const { file_id } = config;
        if (!file_id) return null;
        return `https://pixeldrain.com/api/file/${file_id}`;
      }

      case "gofile": {
        const { file_id } = config;
        if (!file_id) return null;
        return `https://gofile.io/d/${file_id}`;
      }

      case "up4ever": {
        const { file_code, public_url } = config;
        if (public_url) {
          const validated = validateUp4EverUrl(public_url);
          if (validated) return validated;
        }
        if (file_code) {
          return `https://up4ever.net/${file_code}`;
        }
        return null;
      }

      case "custom_url": {
        const { url } = config;
        if (!url) return null;
        try {
          new URL(url);
          return url;
        } catch {
          return null;
        }
      }

      default:
        return null;
    }
  } catch (err) {
    console.error(`Error getting download URL for ${provider}:`, err);
    return null;
  }
}

async function logEgress(adminDb: any, source: any, productId: string, fileSizeBytes: number | null) {
  if (!fileSizeBytes || fileSizeBytes <= 0) return;
  
  try {
    const config = source.config || {};
    const bucket = config.bucket || "product-files";
    const path = config.path || "unknown";
    
    // Call the database function to log egress
    await adminDb.database.rpc("log_storage_egress", {
      p_bucket_name: bucket,
      p_object_path: path,
      p_bytes_transferred: fileSizeBytes,
      p_product_id: productId,
      p_download_source_id: source.id,
      p_user_agent: "download-handler",
      p_referrer: "web"
    });
  } catch (err) {
    console.warn("Failed to log storage egress:", err);
  }
}

async function checkFreeDownloadPaused(adminDb: any): Promise<boolean> {
  try {
    const { data, error } = await adminDb.database
      .from("free_download_controls")
      .select("is_paused")
      .limit(1)
      .single();
    if (error || !data) return false;
    return data.is_paused === true;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const { slug } = await params;
    if (!slug) {
      return NextResponse.json({ error: "Product slug is required" }, { status: 400 });
    }

    const adminDb = getAdminClient();

    const { data: product, error: prodErr } = await adminDb.database
      .from("products")
      .select("id, title, slug, status, product_type, metadata")
      .eq("slug", slug)
      .maybeSingle();

    if (prodErr || !product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (product.status !== "published") {
      return NextResponse.json(
        { error: "This product is not currently available for download" },
        { status: 404 }
      );
    }

    if (product.product_type !== "free") {
      return NextResponse.json(
        { error: "Access denied. Premium software must be ordered through WhatsApp." },
        { status: 403 }
      );
    }

    // Check if free downloads are paused
    const isPaused = await checkFreeDownloadPaused(adminDb);
    if (isPaused) {
      return NextResponse.json(
        { error: "Free downloads are temporarily paused. Please try again later." },
        { status: 503 }
      );
    }

    // 1. Get download sources from new table (primary first, then by priority)
    // Use the public function that excludes config (no credentials exposed)
    const { data: sources, error: sourcesErr } = await adminDb.database.rpc(
      "get_product_download_sources_public",
      { p_product_id: product.id }
    );

    if (!sourcesErr && sources && sources.length > 0) {
      // Try each source in priority order
      for (const source of sources) {
        // For URL generation, we need config - fetch it securely using admin client
        const { data: fullSource, error: fullSourceErr } = await adminDb.database
          .from("product_download_sources")
          .select("config")
          .eq("id", source.id)
          .single();
        
        if (fullSourceErr || !fullSource) continue;
        
        const sourceWithConfig = { ...source, config: fullSource.config };
        const downloadUrl = await getDownloadUrlForSource(adminDb, sourceWithConfig);
        
        if (downloadUrl) {
          // Log successful download source usage and egress
          console.log(`Download from ${source.provider} (${source.display_name}) for product ${slug}`);
          await logEgress(adminDb, sourceWithConfig, product.id, source.file_size_bytes);
          return NextResponse.redirect(downloadUrl, 302);
        }
      }
    }

    // 2. Fallback to legacy metadata fields (for backward compatibility)
    const metadata = product.metadata || {};

    if (metadata.up4ever_public_url && typeof metadata.up4ever_public_url === "string") {
      const validated = validateUp4EverUrl(metadata.up4ever_public_url);
      if (validated) {
        return NextResponse.redirect(validated, 302);
      }
    }

    const externalUrl = validateUp4EverUrl(metadata.external_download_url || "");
    if (externalUrl) {
      return NextResponse.redirect(externalUrl, 302);
    }

    // 3. Fallback to software_releases table (InsForge Storage)
    const { data: release, error: relErr } = await adminDb.database
      .from("software_releases")
      .select("storage_path")
      .eq("product_id", product.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!relErr && release && release.storage_path) {
      const { data: signedData, error: signErr } = await adminDb.storage
        .from("software-packages")
        .createSignedUrl(release.storage_path, 60);

      if (!signErr && signedData?.signedUrl) {
        // Log egress for legacy downloads too
        await logEgress(adminDb, { config: { bucket: "software-packages", path: release.storage_path } }, product.id, null);
        return NextResponse.redirect(signedData.signedUrl, 302);
      }
    }

    return NextResponse.json(
      { error: "No download package is currently attached to this product" },
      { status: 404 }
    );
  } catch (err: any) {
    console.error("Download route error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}