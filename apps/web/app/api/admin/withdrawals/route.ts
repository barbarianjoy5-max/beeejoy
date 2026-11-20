import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin, getUserClient } from "@/lib/insforge-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/withdrawals
 * Lists all withdrawal requests across all sellers with store details.
 */
export async function GET(req: NextRequest) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { adminDb, token } = admin;
    const userClient = getUserClient(token);

    // 1. Fetch all seller withdrawals (RLS allows admin to SELECT)
    const { data: withdrawals, error: withErr } = await userClient.database
      .from("seller_withdrawals")
      .select("*")
      .order("created_at", { ascending: false });

    if (withErr) {
      return NextResponse.json({ error: withErr.message }, { status: 500 });
    }

    // 2. Fetch all vendors for store_name mapping
    const { data: vendors } = await adminDb.database
      .from("vendors")
      .select("id, store_name, slug, user_id, status");

    const vendorMap = new Map((vendors || []).map((v: any) => [v.id, v]));

    // 3. Calculate Overall Financial Metrics across the platform
    // Total Completed BDT Sales
    const { data: completedOrderItems } = await adminDb.database
      .from("order_items")
      .select("vendor_payout_cents, orders!inner(status, currency)")
      .eq("orders.status", "completed")
      .eq("orders.currency", "BDT");

    const totalSellerEarningsCents = (completedOrderItems || []).reduce(
      (acc: number, item: any) => acc + (Number(item.vendor_payout_cents) || 0),
      0
    );

    // Summary calculations on withdrawals
    let pendingCount = 0;
    let pendingBdt = 0;
    let paidOutBdt = 0;
    let approvedBdt = 0;

    const enrichedWithdrawals = (withdrawals || []).map((w: any) => {
      const vendor = vendorMap.get(w.vendor_id);
      const amount = Number(w.amount_bdt) || 0;

      if (w.status === "pending") {
        pendingCount += 1;
        pendingBdt += amount;
      } else if (w.status === "approved") {
        approvedBdt += amount;
      } else if (w.status === "paid") {
        paidOutBdt += amount;
      }

      return {
        ...w,
        vendor: vendor ? { id: vendor.id, store_name: vendor.store_name, slug: vendor.slug } : null,
      };
    });

    return NextResponse.json({
      success: true,
      summary: {
        totalEarningsBdt: (totalSellerEarningsCents / 100).toFixed(2),
        paidOutBdt: paidOutBdt.toFixed(2),
        pendingBdt: pendingBdt.toFixed(2),
        approvedBdt: approvedBdt.toFixed(2),
        pendingCount,
        totalRequestsCount: withdrawals?.length || 0,
      },
      withdrawals: enrichedWithdrawals,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

/**
 * POST /api/admin/withdrawals
 * Processes a withdrawal request transition by invoking public.admin_update_seller_withdrawal RPC.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const withdrawalId = typeof body.withdrawalId === "string" ? body.withdrawalId.trim() : "";
    const newStatus = typeof body.newStatus === "string" ? body.newStatus.trim().toLowerCase() : "";
    const rejectionReason = typeof body.rejectionReason === "string" ? body.rejectionReason.trim() : null;
    const transactionReference = typeof body.transactionReference === "string" ? body.transactionReference.trim() : null;
    const notes = typeof body.notes === "string" ? body.notes.trim() : null;

    if (!withdrawalId) {
      return NextResponse.json({ error: "withdrawalId is required." }, { status: 400 });
    }

    if (!["approved", "paid", "rejected"].includes(newStatus)) {
      return NextResponse.json(
        { error: "newStatus must be 'approved', 'paid', or 'rejected'." },
        { status: 400 }
      );
    }

    if (newStatus === "rejected" && (!rejectionReason || rejectionReason.length === 0)) {
      return NextResponse.json({ error: "Rejection reason is mandatory when rejecting a withdrawal." }, { status: 400 });
    }

    if (newStatus === "paid" && (!transactionReference || transactionReference.length === 0)) {
      return NextResponse.json({ error: "Transaction reference is mandatory when marking a withdrawal as paid." }, { status: 400 });
    }

    // Call existing RPC: public.admin_update_seller_withdrawal(uuid, text, text, text, text)
    const userClient = getUserClient(admin.token);
    const { data: rpcData, error: rpcErr } = await userClient.database.rpc(
      "admin_update_seller_withdrawal",
      {
        p_withdrawal_id: withdrawalId,
        p_new_status: newStatus,
        p_rejection_reason: rejectionReason,
        p_transaction_reference: transactionReference,
        p_notes: notes,
      }
    );

    if (rpcErr) {
      return NextResponse.json(
        { error: rpcErr.message || "Failed to update withdrawal status." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      withdrawal: rpcData,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
