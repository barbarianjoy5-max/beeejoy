import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/insforge-server";
import { validateUp4EverUrl } from "@/lib/external-download";

interface RouteParams {
  params: Promise<{ slug: string }>;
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

    const { data: release, error: relErr } = await adminDb.database
      .from("software_releases")
      .select("storage_path")
      .eq("product_id", product.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (relErr || !release || !release.storage_path) {
      return NextResponse.json(
        { error: "No download package is currently attached to this product" },
        { status: 404 }
      );
    }

    const { data: signedData, error: signErr } = await adminDb.storage
      .from("software-packages")
      .createSignedUrl(release.storage_path, 60);

    if (signErr || !signedData?.signedUrl) {
      console.error("Failed to generate signed download URL:", signErr);
      return NextResponse.json(
        { error: "Failed to generate secure download link" },
        { status: 500 }
      );
    }

    return NextResponse.redirect(signedData.signedUrl, 302);
  } catch (err: any) {
    console.error("Download route error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}