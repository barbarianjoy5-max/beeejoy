import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";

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

    // Add calculated fields
    const alertsWithUsage = (data || []).map((alert) => ({
      ...alert,
      usage_percent: alert.quota_bytes > 0 
        ? Number(((alert.used_bytes / alert.quota_bytes) * 100).toFixed(2))
        : 0,
      remaining_bytes: alert.quota_bytes - alert.used_bytes,
      remaining_gb: ((alert.quota_bytes - alert.used_bytes) / (1024 * 1024 * 1024)).toFixed(2),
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
    const { bucket_name, quota_bytes, threshold_percent } = body;

    if (!bucket_name || !quota_bytes) {
      return NextResponse.json({ error: "bucket_name and quota_bytes are required" }, { status: 400 });
    }

    const { data, error } = await auth.adminDb.database
      .from("storage_quota_alerts")
      .upsert({
        bucket_name,
        quota_bytes,
        used_bytes: 0,
        threshold_percent: threshold_percent || 70.00,
        alert_triggered: false,
      }, { onConflict: "bucket_name" })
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
    if (quota_bytes !== undefined) updateData.quota_bytes = quota_bytes;
    if (used_bytes !== undefined) updateData.used_bytes = used_bytes;
    if (threshold_percent !== undefined) updateData.threshold_percent = threshold_percent;
    if (alert_triggered !== undefined) updateData.alert_triggered = alert_triggered;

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