import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const bucket = searchParams.get("bucket");
    const productId = searchParams.get("productId");
    const limit = parseInt(searchParams.get("limit") || "100", 10);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    let query = auth.adminDb.database
      .from("storage_egress_logs")
      .select("*", { count: "exact" })
      .order("downloaded_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (bucket) {
      query = query.eq("bucket_name", bucket);
    }
    if (productId) {
      query = query.eq("product_id", productId);
    }

    const { data, error, count } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: stats, error: statsErr } = await auth.adminDb.database
      .from("storage_egress_logs")
      .select("bucket_name, bytes_transferred");

    let totalBytes = 0;
    const byBucket: Record<string, number> = {};
    if (!statsErr && stats) {
      for (const row of stats) {
        const bytes = Number(row.bytes_transferred) || 0;
        totalBytes += bytes;
        byBucket[row.bucket_name] = (byBucket[row.bucket_name] || 0) + bytes;
      }
    }

    return NextResponse.json({
      logs: data || [],
      totalCount: count ?? (stats?.length || 0),
      summary: {
        total_bytes: totalBytes,
        total_gb: (totalBytes / (1024 * 1024 * 1024)).toFixed(2),
        by_bucket: byBucket,
      },
    });
  } catch (err: any) {
    console.error("Error fetching egress logs:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
