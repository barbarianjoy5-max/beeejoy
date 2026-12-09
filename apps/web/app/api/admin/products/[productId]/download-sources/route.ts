import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import { DownloadProvider, DownloadSourceStatus, DOWNLOAD_PROVIDERS, DOWNLOAD_SOURCE_STATUSES } from "@/lib/types";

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

    // Verify product exists
    const { data: product, error: productError } = await auth.adminDb.database
      .from("products")
      .select("id")
      .eq("id", productId)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Get download sources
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

    // Verify product exists
    const { data: product, error: productError } = await auth.adminDb.database
      .from("products")
      .select("id")
      .eq("id", productId)
      .maybeSingle();

    if (productError || !product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Validate input
    const { provider, display_name, priority, is_primary, config, direct_download_url, file_name, file_size_bytes, checksum_sha256 } = body;

    if (!provider || !DOWNLOAD_PROVIDERS.includes(provider)) {
      return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
    }

    if (!display_name || !display_name.trim()) {
      return NextResponse.json({ error: "Display name is required" }, { status: 400 });
    }

    // If setting as primary, unset other primary sources for this product
    if (is_primary) {
      await auth.adminDb.database
        .from("product_download_sources")
        .update({ is_primary: false })
        .eq("product_id", productId)
        .eq("is_primary", true);
    }

    // Create download source
    const { data: source, error } = await auth.adminDb.database
      .from("product_download_sources")
      .insert([
        {
          product_id: productId,
          provider,
          display_name: display_name.trim(),
          priority: priority || 100,
          is_primary: is_primary || false,
          status: "active" as DownloadSourceStatus,
          config: config || {},
          direct_download_url: direct_download_url || null,
          file_name: file_name || null,
          file_size_bytes: file_size_bytes || null,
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