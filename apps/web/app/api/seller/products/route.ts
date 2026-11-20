import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSeller } from "@/lib/insforge-server";
import {
  expireVendorMembership,
  getMembershipGlobalRules,
  resolveVendorMembershipState,
} from "@/lib/membership-plans";
import { deleteReplacedPublicAsset, publicAssetPathFromUrl } from "@/lib/storage-cleanup";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSeller(req);
    if (!auth) {
      return NextResponse.json(
        { error: "Access denied. Active seller account required." },
        { status: 403 }
      );
    }

    const { data: products, error } = await auth.adminDb.database
      .from("products")
      .select("*, software_releases(id, version_str, storage_path, file_size_bytes, is_active)")
      .eq("vendor_id", auth.vendor.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ products: products || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSeller(req);
    if (!auth) {
      return NextResponse.json(
        { error: "Access denied. Active seller account required." },
        { status: 403 }
      );
    }

    // Stage 4.5: membership_required sellers cannot create NEW products.
    // Lazily run the existing expiry transition first so a lapsed paid term
    // is resolved before the state check, then re-read the vendor row.
    await expireVendorMembership(auth.vendor.id, auth.adminDb);
    const { data: freshVendor } = await auth.adminDb.database
      .from("vendors")
      .select("*")
      .eq("id", auth.vendor.id)
      .maybeSingle();
    if (freshVendor) auth.vendor = freshVendor;

    const globalRules = await getMembershipGlobalRules();
    const membershipState = resolveVendorMembershipState(
      auth.vendor,
      globalRules.free_basic_on_registration
    );
    if (membershipState === "membership_required") {
      return NextResponse.json(
        {
          error:
            "Membership required. Your seller membership has expired or Free Basic access is not available. Please renew or upgrade your membership to create new products.",
          code: "MEMBERSHIP_REQUIRED",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const rawSlug = typeof body.slug === "string" ? body.slug.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const productType = body.productType === "premium" ? "premium" : "free";
    const currency = body.currency === "USD" ? "USD" : "BDT";
    const priceStr = String(body.price ?? body.priceBdt ?? "0").trim();
    const rawWhatsApp = typeof body.whatsappNumber === "string" ? body.whatsappNumber.trim() : "";
    const youtubeUrl = typeof body.youtubeUrl === "string" ? body.youtubeUrl.trim() : "";
    const pendingVideoPath = typeof body.pendingVideoPath === "string" ? body.pendingVideoPath.trim() : null;
    const thumbnailUrl = typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : null;
    const zipStoragePath = typeof body.zipStoragePath === "string" ? body.zipStoragePath.trim() : null;
    const zipSize = typeof body.zipSize === "number" ? body.zipSize : null;
    const categoryId = typeof body.categoryId === "string" && body.categoryId.trim() ? body.categoryId.trim() : null;

    if (!title) {
      return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    }

    const cleanSlug = rawSlug
      .toLowerCase()
      .replace(/[^a-z0-9\-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    if (!cleanSlug || cleanSlug.length < 2) {
      return NextResponse.json({ error: "Valid product slug is required" }, { status: 400 });
    }

    // Enforce Product Upload Limit (count only published and pending_review products)
    const maxProducts = typeof auth.vendor.product_limit === "number" ? auth.vendor.product_limit : 5;
    const { count: currentProductCount, error: countErr } = await auth.adminDb.database
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", auth.vendor.id)
      .in("status", ["published", "pending_review"]);

    if (!countErr && currentProductCount !== null && currentProductCount >= maxProducts) {
      return NextResponse.json(
        {
          error: `Product upload limit reached (${currentProductCount}/${maxProducts} products). Upgrade your membership plan to list more products.`,
        },
        { status: 403 }
      );
    }

    // Check slug uniqueness
    const { data: slugExisting } = await auth.adminDb.database
      .from("products")
      .select("id")
      .eq("slug", cleanSlug)
      .maybeSingle();

    if (slugExisting) {
      return NextResponse.json(
        { error: `The product slug "${cleanSlug}" is already taken.` },
        { status: 409 }
      );
    }

    // Validate category exists when provided
    if (categoryId) {
      const { data: cat } = await auth.adminDb.database
        .from("categories")
        .select("id")
        .eq("id", categoryId)
        .maybeSingle();
      if (!cat) {
        return NextResponse.json({ error: "Selected category is invalid." }, { status: 400 });
      }
    }

    // WhatsApp & Price Validation
    const cleanWhatsApp = rawWhatsApp.replace(/[\s\+\-\(\)]/g, "").trim();

    // Enforce WhatsApp permission based on seller's active membership
    if (auth.vendor.whatsapp_enabled === false) {
      if (productType === "premium") {
        return NextResponse.json(
          { error: "Direct WhatsApp orders are disabled on your current plan. Upgrade your membership plan to sell Premium software." },
          { status: 403 }
        );
      }
      if (cleanWhatsApp) {
        return NextResponse.json(
          { error: "WhatsApp contact display is disabled on your current membership plan. Upgrade to enable." },
          { status: 403 }
        );
      }
    }

    let priceCents = 0;

    if (productType === "premium") {
      const parsedPrice = parseFloat(priceStr);
      if (!priceStr || isNaN(parsedPrice) || parsedPrice <= 0) {
        return NextResponse.json(
          { error: "Please enter a valid price (greater than 0) for Premium software." },
          { status: 400 }
        );
      }
      if (!cleanWhatsApp || !/^[0-9]{7,15}$/.test(cleanWhatsApp)) {
        return NextResponse.json(
          { error: "WhatsApp contact number (7-15 digits) is required for Premium software." },
          { status: 400 }
        );
      }
      priceCents = Math.round(parsedPrice * 100);
    } else {
      if (cleanWhatsApp && !/^[0-9]{7,15}$/.test(cleanWhatsApp)) {
        return NextResponse.json(
          { error: "Please enter a valid international WhatsApp number (7-15 digits) or leave it empty." },
          { status: 400 }
        );
      }
    }

    const metadataPayload: Record<string, any> = {};
    if (youtubeUrl) metadataPayload.youtube_url = youtubeUrl;
    if (cleanWhatsApp) metadataPayload.whatsapp_number = cleanWhatsApp;
    if (pendingVideoPath) {
      // Security: ensure the pending video is stored within this seller's vendor folder
      if (!pendingVideoPath.startsWith(`pending-videos/${auth.vendor.id}/`)) {
        return NextResponse.json({ error: "Invalid video storage path." }, { status: 403 });
      }
      if (!/\.(mp4|webm|mov)$/i.test(pendingVideoPath)) {
        return NextResponse.json(
          { error: "Invalid video format. Only MP4, WebM, and MOV are allowed." },
          { status: 400 }
        );
      }
      metadataPayload.pending_video_path = pendingVideoPath;
    }

    // Strict Security:
    // 1. Force vendor_id to authenticated seller's vendor.id
    // 2. Force status to 'pending_review' (seller CANNOT publish directly)
    const { data: newProduct, error: prodErr } = await auth.adminDb.database
      .from("products")
      .insert([
        {
          vendor_id: auth.vendor.id,
          category_id: categoryId,
          title,
          slug: cleanSlug,
          description: description || null,
          product_type: productType,
          price_cents: priceCents,
          currency: currency,
          status: "pending_review",
          thumbnail_url: thumbnailUrl,
          metadata: metadataPayload,
          is_featured: false,
        },
      ])
      .select()
      .single();

    if (prodErr || !newProduct) {
      return NextResponse.json(
        { error: prodErr?.message || "Failed to create product record" },
        { status: 500 }
      );
    }

    // Attach software release if ZIP path was provided
    if (zipStoragePath) {
      await auth.adminDb.database.from("software_releases").insert([
        {
          product_id: newProduct.id,
          version_str: "v1.0.0",
          storage_path: zipStoragePath,
          changelog: "Initial release package",
          file_size_bytes: zipSize,
          is_active: true,
        },
      ]);
    }

    return NextResponse.json({
      success: true,
      message: "Product submitted successfully! It is now Pending Review by Admin.",
      product: newProduct,
    });
  } catch (err: any) {
    console.error("Seller create product error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSeller(req);
    if (!auth) {
      return NextResponse.json(
        { error: "Access denied. Active seller account required." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const productId = typeof body.id === "string" ? body.id : "";

    if (!productId) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    // Verify product exists and is owned by this seller
    const { data: existingProd, error: findErr } = await auth.adminDb.database
      .from("products")
      .select("*")
      .eq("id", productId)
      .maybeSingle();

    if (findErr || !existingProd) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (existingProd.vendor_id !== auth.vendor.id) {
      return NextResponse.json(
        { error: "Access denied. You can only edit your own products." },
        { status: 403 }
      );
    }

    const title = typeof body.title === "string" ? body.title.trim() : existingProd.title;
    const rawSlug = typeof body.slug === "string" ? body.slug.trim() : existingProd.slug;
    const description = typeof body.description === "string" ? body.description.trim() : (existingProd.description || "");
    const productType = body.productType === "premium" ? "premium" : "free";
    const currency = body.currency === "USD" ? "USD" : (body.currency === "BDT" ? "BDT" : (existingProd.currency || "BDT"));
    const priceStr = String(body.price ?? body.priceBdt ?? (existingProd.price_cents / 100)).trim();
    const rawWhatsApp = typeof body.whatsappNumber === "string" ? body.whatsappNumber.trim() : (existingProd.metadata?.whatsapp_number || "");
    const youtubeUrl = typeof body.youtubeUrl === "string" ? body.youtubeUrl.trim() : "";
    const pendingVideoPath = typeof body.pendingVideoPath === "string" ? body.pendingVideoPath.trim() : null;
    const removeVideo = Boolean(body.removeVideo);
    const thumbnailUrl = typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : existingProd.thumbnail_url;
    const zipStoragePath = typeof body.zipStoragePath === "string" ? body.zipStoragePath.trim() : null;
    const zipSize = typeof body.zipSize === "number" ? body.zipSize : null;
    const categoryId =
      body.categoryId === null
        ? null
        : typeof body.categoryId === "string" && body.categoryId.trim()
        ? body.categoryId.trim()
        : existingProd.category_id || null;

    const cleanSlug = rawSlug
      .toLowerCase()
      .replace(/[^a-z0-9\-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    // Check slug uniqueness if changed
    if (cleanSlug !== existingProd.slug) {
      const { data: slugExisting } = await auth.adminDb.database
        .from("products")
        .select("id")
        .eq("slug", cleanSlug)
        .neq("id", productId)
        .maybeSingle();

      if (slugExisting) {
        return NextResponse.json(
          { error: `The product slug "${cleanSlug}" is already taken.` },
          { status: 409 }
        );
      }
    }

    if (categoryId) {
      const { data: cat } = await auth.adminDb.database
        .from("categories")
        .select("id")
        .eq("id", categoryId)
        .maybeSingle();
      if (!cat) {
        return NextResponse.json({ error: "Selected category is invalid." }, { status: 400 });
      }
    }

    const cleanWhatsApp = rawWhatsApp.replace(/[\s\+\-\(\)]/g, "").trim();

    if (auth.vendor.whatsapp_enabled === false) {
      if (productType === "premium") {
        return NextResponse.json(
          { error: "Direct WhatsApp orders are disabled on your current plan. Upgrade your membership plan to sell Premium software." },
          { status: 403 }
        );
      }
      if (cleanWhatsApp) {
        return NextResponse.json(
          { error: "WhatsApp contact display is disabled on your current membership plan. Upgrade to enable." },
          { status: 403 }
        );
      }
    }

    let priceCents = 0;

    if (productType === "premium") {
      const parsedPrice = parseFloat(priceStr);
      if (!priceStr || isNaN(parsedPrice) || parsedPrice <= 0) {
        return NextResponse.json(
          { error: "Please enter a valid price (greater than 0) for Premium software." },
          { status: 400 }
        );
      }
      if (!cleanWhatsApp || !/^[0-9]{7,15}$/.test(cleanWhatsApp)) {
        return NextResponse.json(
          { error: "WhatsApp contact number (7-15 digits) is required for Premium software." },
          { status: 400 }
        );
      }
      priceCents = Math.round(parsedPrice * 100);
    } else {
      if (cleanWhatsApp && !/^[0-9]{7,15}$/.test(cleanWhatsApp)) {
        return NextResponse.json(
          { error: "Please enter a valid international WhatsApp number (7-15 digits) or leave it empty." },
          { status: 400 }
        );
      }
    }

    const metadataPayload: Record<string, any> = {
      ...(existingProd.metadata || {}),
    };

    if (youtubeUrl) {
      metadataPayload.youtube_url = youtubeUrl;
      // If switching to YouTube, remove any pending video
      delete metadataPayload.pending_video_path;
    } else if (body.youtubeUrl !== undefined) {
      delete metadataPayload.youtube_url;
    }

    if (pendingVideoPath) {
      if (!pendingVideoPath.startsWith(`pending-videos/${auth.vendor.id}/`)) {
        return NextResponse.json({ error: "Invalid video storage path." }, { status: 403 });
      }
      if (!/\.(mp4|webm|mov)$/i.test(pendingVideoPath)) {
        return NextResponse.json(
          { error: "Invalid video format. Only MP4, WebM, and MOV are allowed." },
          { status: 400 }
        );
      }
      metadataPayload.pending_video_path = pendingVideoPath;
      // Video upload chosen -> clear youtube_url
      delete metadataPayload.youtube_url;
    }

    if (removeVideo) {
      delete metadataPayload.pending_video_path;
      delete metadataPayload.demo_video_path;
      delete metadataPayload.youtube_url;
    }

    if (cleanWhatsApp) metadataPayload.whatsapp_number = cleanWhatsApp;
    else delete metadataPayload.whatsapp_number;

    // Notice: Any edit by seller resubmits product to 'pending_review'
    // Sellers CANNOT keep or set 'published' themselves
    const { data: updatedProduct, error: updErr } = await auth.adminDb.database
      .from("products")
      .update({
        title,
        slug: cleanSlug,
        category_id: categoryId,
        description: description || null,
        product_type: productType,
        price_cents: priceCents,
        currency: currency,
        status: "pending_review",
        thumbnail_url: thumbnailUrl,
        metadata: metadataPayload,
        updated_at: new Date().toISOString(),
      })
      .eq("id", productId)
      .select()
      .single();

    if (updErr || !updatedProduct) {
      return NextResponse.json(
        { error: updErr?.message || "Failed to update product" },
        { status: 500 }
      );
    }

    // If new zip uploaded, update active software release
    if (zipStoragePath) {
      await auth.adminDb.database
        .from("software_releases")
        .update({ is_active: false })
        .eq("product_id", productId);

      await auth.adminDb.database.from("software_releases").insert([
        {
          product_id: productId,
          version_str: "v1.0.1",
          storage_path: zipStoragePath,
          changelog: "Updated product release package",
          file_size_bytes: zipSize,
          is_active: true,
        },
      ]);
    }

    // Safe thumbnail orphan cleanup: only AFTER the product update succeeded.
    // The old object is deleted only when it lives under thumbnails/, its key
    // contains this product's old or new slug (same-product ownership), and no
    // other product row still references the URL. Any failure keeps the file.
    const oldThumbnailUrl = existingProd.thumbnail_url;
    if (oldThumbnailUrl && oldThumbnailUrl !== thumbnailUrl) {
      const oldKey = publicAssetPathFromUrl(oldThumbnailUrl);
      const slugOwned =
        oldKey &&
        oldKey.startsWith("thumbnails/") &&
        (oldKey.includes(existingProd.slug) || oldKey.includes(cleanSlug));
      if (slugOwned) {
        await deleteReplacedPublicAsset(
          auth.adminDb,
          oldThumbnailUrl,
          "thumbnails/",
          async () => {
            const { data: refs } = await auth.adminDb.database
              .from("products")
              .select("id")
              .eq("thumbnail_url", oldThumbnailUrl)
              .limit(1);
            return Array.isArray(refs) && refs.length > 0;
          }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: "Product updated and resubmitted for Admin review.",
      product: updatedProduct,
    });
  } catch (err: any) {
    console.error("Seller update product error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
