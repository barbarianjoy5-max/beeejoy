import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data, error } = await auth.adminDb.database
      .from("storage_quota_alerts")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const alertsWithUsage = (data || []).map((alert) => ({
      ...alert,
      usage_percent:
        alert.quota_bytes > 0
          ? Number(((alert.used_bytes / alert.quota_bytes) * 100).toFixed(2))
          : 0,
      remaining_bytes: Math.max(0, alert.quota_bytes - alert.used_bytes),
      remaining_gb: (Math.max(0, alert.quota_bytes - alert.used_bytes) / (1024 * 1024 * 1024)).toFixed(2),
    }));

    return NextResponse.json({ alerts: alertsWithUsage });
  } catch (err: any) {
    console.error("Error fetching quota alerts:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const bucketName = typeof body.bucket_name === "string" ? body.bucket_name.trim() : "";
    const quotaBytes = Number(body.quota_bytes);
    const thresholdPercent = body.threshold_percent !== undefined ? Number(body.threshold_percent) : 70;

    if (!bucketName || !Number.isFinite(quotaBytes) || quotaBytes <= 0) {
      return NextResponse.json({ error: "bucket_name and positive quota_bytes are required" }, { status: 400 });
    }

    if (!Number.isFinite(thresholdPercent) || thresholdPercent <= 0 || thresholdPercent > 100) {
      return NextResponse.json({ error: "threshold_percent must be between 1 and 100" }, { status: 400 });
    }

    // Preserve/recompute accumulated egress from logs for this bucket
    const { data: logs } = await auth.adminDb.database
      .from("storage_egress_logs")
      .select("bytes_transferred")
      .eq("bucket_name", bucketName);

    const accumulatedBytes = (logs || []).reduce(
      (sum: number, r: any) => sum + (Number(r.bytes_transferred) || 0),
      0
    );

    const thresholdBytes = (quotaBytes * thresholdPercent) / 100;
    const isTriggered = accumulatedBytes >= thresholdBytes;

    const { data, error } = await auth.adminDb.database
      .from("storage_quota_alerts")
      .upsert(
        {
          bucket_name: bucketName,
          quota_bytes: Math.round(quotaBytes),
          used_bytes: Math.round(accumulatedBytes),
          threshold_percent: thresholdPercent,
          alert_triggered: isTriggered,
          alert_sent_at: isTriggered ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "bucket_name" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ alert: data, message: "Quota alert configured successfully!" });
  } catch (err: any) {
    console.error("Error creating quota alert:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { bucket_name, quota_bytes, used_bytes, threshold_percent, alert_triggered } = body;

    if (!bucket_name) {
      return NextResponse.json({ error: "bucket_name is required" }, { status: 400 });
    }

    const updateData: Record<string, any> = { updated_at: new Date().toISOString() };
    if (quota_bytes !== undefined) updateData.quota_bytes = Math.round(Number(quota_bytes));
    if (used_bytes !== undefined) updateData.used_bytes = Math.round(Number(used_bytes));
    if (threshold_percent !== undefined) updateData.threshold_percent = Number(threshold_percent);
    if (alert_triggered !== undefined) {
      updateData.alert_triggered = Boolean(alert_triggered);
      if (!alert_triggered) updateData.alert_sent_at = null;
    }

    const { data, error } = await auth.adminDb.database
      .from("storage_quota_alerts")
      .update(updateData)
      .eq("bucket_name", bucket_name)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ alert: data, message: "Quota alert updated successfully!" });
  } catch (err: any) {
    console.error("Error updating quota alert:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
