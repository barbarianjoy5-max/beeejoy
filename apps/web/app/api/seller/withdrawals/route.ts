import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSeller, getUserClient } from "@/lib/insforge-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/seller/withdrawals
 * Returns the authenticated seller's dynamic financial summary and withdrawal history.
 *
 * Rules:
 * - Completed BDT orders only.
 * - order_items.vendor_payout_cents summed.
 * - order_items.vendor_id is the authoritative seller ownership field.
 * - Encumbered = pending + approved + paid withdrawals.
 * - Rejected withdrawals release reserved balance.
 * - Membership payments are excluded.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSeller(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized or vendor not active." }, { status: 401 });
    }

    const { vendor, token, adminDb } = auth;

    // 1. Calculate Gross Completed BDT Earnings
    // Join order_items with orders where status = 'completed' AND currency = 'BDT'
    const { data: orderItems, error: itemsErr } = await adminDb.database
      .from("order_items")
      .select("vendor_payout_cents, orders!inner(id, status, currency)")
      .eq("vendor_id", vendor.id)
      .eq("orders.status", "completed")
      .eq("orders.currency", "BDT");

    if (itemsErr) {
      return NextResponse.json({ error: itemsErr.message }, { status: 500 });
    }

    const totalEarnedCents = (orderItems || []).reduce((acc: number, item: any) => {
      const cents = Number(item.vendor_payout_cents) || 0;
      return acc + cents;
    }, 0);

    // 2. Fetch all withdrawals for this vendor using authenticated user client (RLS enforced)
    const userClient = getUserClient(token);
    const { data: withdrawals, error: withErr } = await userClient.database
      .from("seller_withdrawals")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false });

    if (withErr) {
      return NextResponse.json({ error: withErr.message }, { status: 500 });
    }

    // 3. Compute Encumbered & Available Balances in Cents
    let pendingCents = 0;
    let approvedCents = 0;
    let paidCents = 0;

    for (const w of withdrawals || []) {
      const amountCents = Math.round(Number(w.amount_bdt) * 100) || 0;
      if (w.status === "pending") pendingCents += amountCents;
      else if (w.status === "approved") approvedCents += amountCents;
      else if (w.status === "paid") paidCents += amountCents;
      // 'rejected' does not encumber funds
    }

    const encumberedCents = pendingCents + approvedCents + paidCents;
    const reservedCents = pendingCents + approvedCents; // Currently reserved pending/approved
    const availableCents = Math.max(0, totalEarnedCents - encumberedCents);

    return NextResponse.json({
      success: true,
      summary: {
        totalEarnedBdt: (totalEarnedCents / 100).toFixed(2),
        paidOutBdt: (paidCents / 100).toFixed(2),
        reservedBdt: (reservedCents / 100).toFixed(2),
        pendingBdt: (pendingCents / 100).toFixed(2),
        approvedBdt: (approvedCents / 100).toFixed(2),
        availableBdt: (availableCents / 100).toFixed(2),
        pendingCount: (withdrawals || []).filter((w: any) => w.status === "pending").length,
      },
      withdrawals: withdrawals || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

/**
 * POST /api/seller/withdrawals
 * Submits a new withdrawal request by invoking public.request_seller_withdrawal RPC.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSeller(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized or vendor not active." }, { status: 401 });
    }

    const { vendor, token } = auth;
    const body = await req.json().catch(() => null);

    if (!body) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const rawAmount = body.amount;
    const amountNum = Number(rawAmount);

    if (!rawAmount || isNaN(amountNum) || amountNum <= 0) {
      return NextResponse.json(
        { error: "Withdrawal amount must be a valid positive number." },
        { status: 400 }
      );
    }

    // Check scale (at most 2 decimal places)
    const amountStr = String(rawAmount).trim();
    if (amountStr.includes(".")) {
      const decimals = amountStr.split(".")[1];
      if (decimals && decimals.length > 2) {
        return NextResponse.json(
          { error: "Withdrawal amount cannot have more than 2 decimal places." },
          { status: 400 }
        );
      }
    }

    const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.trim().toLowerCase() : "";
    if (!["bkash", "nagad", "bank"].includes(paymentMethod)) {
      return NextResponse.json(
        { error: "Invalid payment method. Allowed methods: bkash, nagad, bank." },
        { status: 400 }
      );
    }

    const accountNumber = typeof body.accountNumber === "string" ? body.accountNumber.trim() : "";
    if (!accountNumber) {
      return NextResponse.json({ error: "Account number is required." }, { status: 400 });
    }

    const rawDetails = body.accountDetails;
    let accountDetails: Record<string, any> = {};
    if (rawDetails && typeof rawDetails === "object" && !Array.isArray(rawDetails)) {
      accountDetails = rawDetails;
    } else if (typeof rawDetails === "string" && rawDetails.trim()) {
      accountDetails = { note: rawDetails.trim() };
    }

    // Call existing RPC: public.request_seller_withdrawal(uuid, numeric, text, text, jsonb)
    const userClient = getUserClient(token);
    const { data: rpcData, error: rpcErr } = await userClient.database.rpc(
      "request_seller_withdrawal",
      {
        p_vendor_id: vendor.id,
        p_amount_bdt: amountNum,
        p_payment_method: paymentMethod,
        p_account_number: accountNumber,
        p_account_details: accountDetails,
      }
    );

    if (rpcErr) {
      return NextResponse.json(
        { error: rpcErr.message || "Failed to submit withdrawal request." },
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
