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
      .from("free_download_controls")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({
        control: {
          id: "default",
          is_paused: false,
          paused_by: null,
          paused_at: null,
          pause_reason: null,
        },
      });
    }

    return NextResponse.json({ control: data });
  } catch (err: any) {
    console.error("Error fetching free download control:", err);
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
    const { is_paused, pause_reason } = body;

    if (typeof is_paused !== "boolean") {
      return NextResponse.json({ error: "is_paused (boolean) is required" }, { status: 400 });
    }

    const updateData: Record<string, any> = {
      is_paused,
      updated_at: new Date().toISOString(),
    };

    if (is_paused) {
      updateData.paused_by = auth.user.id;
      updateData.paused_at = new Date().toISOString();
      updateData.pause_reason =
        typeof pause_reason === "string" && pause_reason.trim()
          ? pause_reason.trim()
          : "Manually paused by admin";
    } else {
      updateData.paused_by = null;
      updateData.paused_at = null;
      updateData.pause_reason = null;
    }

    const { data: existingRow } = await auth.adminDb.database
      .from("free_download_controls")
      .select("id")
      .limit(1)
      .maybeSingle();

    const queryResult = existingRow?.id
      ? await auth.adminDb.database
          .from("free_download_controls")
          .update(updateData)
          .eq("id", existingRow.id)
          .select()
          .single()
      : await auth.adminDb.database
          .from("free_download_controls")
          .insert([updateData])
          .select()
          .single();

    if (queryResult.error) {
      return NextResponse.json({ error: queryResult.error.message }, { status: 500 });
    }

    return NextResponse.json({
      control: queryResult.data,
      message: is_paused ? "Free downloads paused successfully!" : "Free downloads resumed successfully!",
    });
  } catch (err: any) {
    console.error("Error updating free download control:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
