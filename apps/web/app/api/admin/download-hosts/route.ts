// ==============================================================================
// Admin API: approved external download hosts
//
// GET  -> current admin-managed host list plus the built-in/environment hosts
// PUT  -> replace the admin-managed list (persisted in site_settings)
//
// This is the admin-managed half of the provider configuration: sellers may
// only link to hosts that are either a built-in provider host or approved here.
// ==============================================================================

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/insforge-server";
import {
  loadAdminApprovedHosts,
  saveAdminApprovedHosts,
} from "@/lib/download/approved-hosts";
import {
  PROVIDER_DEFAULT_HOSTS,
  SHARED_APPROVED_HOSTS,
  normalizeApprovedHostEntry,
} from "@/lib/download/url-validation";
import { getConfiguredExternalHosts } from "@/lib/external-download";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const snapshot = await loadAdminApprovedHosts(auth.adminDb);

    return NextResponse.json({
      hosts: snapshot.hosts,
      updated_at: snapshot.updated_at,
      built_in_hosts: [...new Set(Object.values(PROVIDER_DEFAULT_HOSTS).flat().concat(SHARED_APPROVED_HOSTS))],
      env_hosts: getConfiguredExternalHosts(),
      providers: PROVIDER_DEFAULT_HOSTS,
    });
  } catch (err: any) {
    console.error("Approved download hosts GET error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const raw = body?.hosts;
    const entries = Array.isArray(raw)
      ? raw
      : String(raw ?? "")
          .split(/[\s,]+/)
          .filter(Boolean);

    const ignored = entries
      .map((entry: unknown) => String(entry).trim())
      .filter((entry: string) => entry.length > 0 && normalizeApprovedHostEntry(entry) === null);

    const hosts = await saveAdminApprovedHosts(auth.adminDb, entries);

    return NextResponse.json({
      hosts,
      ignored,
      message:
        hosts.length === 0
          ? "Approved host list cleared. Only built-in provider hosts are accepted."
          : `${hosts.length} approved host${hosts.length === 1 ? "" : "s"} saved.` +
            (ignored.length > 0
              ? ` ${ignored.length} entry(ies) were ignored because they are not public hostnames: ${ignored.join(", ")}`
              : ""),
    });
  } catch (err: any) {
    console.error("Approved download hosts PUT error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
