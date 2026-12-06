import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSeller } from "@/lib/insforge-server";
import {
  expireVendorMembership,
  getMembershipGlobalRules,
  resolveVendorMembershipState,
} from "@/lib/membership-plans";
import { deleteReplacedPublicAsset, publicAssetPathFromUrl } from "@/lib/storage-cleanup";
import { validateUp4EverUrl } from "@/lib/external-download";
import { uploadFile as uploadToUp4Ever, isFeatureEnabled as isUp4EverEnabled, getMaxUploadBytes } from "@/lib/up4ever";

// Simple in-memory deduplication cache for FREE product submissions
// Key: vendorId:slug (or vendorId:fileName for new products)
// Value: timestamp of submission
// TTL: 30 seconds - prevents rapid double-clicks
const submissionCache = new Map<string, number>();
const SUBMISSION_CACHE_TTL_MS = 30_000;

function getCacheKey(vendorId: string, slug: string, fileName?: string): string {
  return `${vendorId}:${slug}${fileName ? `:${fileName}` : ""}`;
}

function checkAndMarkSubmission(vendorId: string, slug: string, fileName?: string): boolean {
  const key = getCacheKey(vendorId, slug, fileName);
  const now = Date.now();
  const existing = submissionCache.get(key);
  
  if (existing && now - existing < SUBMISSION_CACHE_TTL_MS) {
    return false; // Duplicate detected
  }
  
  submissionCache.set(key, now);
  
  // Cleanup old entries periodically
  if (submissionCache.size > 1000) {
    for (const [k, v] of submissionCache.entries()) {
      if (now - v > SUBMISSION_CACHE_TTL_MS) {
        submissionCache.delete(k);
      }
    }
  }
  
  return true; // First submission
}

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

function parseJsonBody(body: any) {
  return {
    title: typeof body.title === "string" ? body.title.trim() : "",
    rawSlug: typeof body.slug === "string" ? body.slug.trim() : "",
    description: typeof body.description === "string" ? body.description.trim() : "",
    productType: body.productType === "premium" ? "premium" : "free",
    currency: body.currency === "USD" ? "USD" : "BDT",
    priceStr: String(body.price ?? body.priceBdt ?? "0").trim(),
    rawWhatsApp: typeof body.whatsappNumber === "string" ? body.whatsappNumber.trim() : "",
    youtubeUrl: typeof body.youtubeUrl === "string" ? body.youtubeUrl.trim() : "",
    pendingVideoPath: typeof body.pendingVideoPath === "string" ? body.pendingVideoPath.trim() : null,
    thumbnailUrl: typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : null,
    zipStoragePath: typeof body.zipStoragePath === "string" ? body.zipStoragePath.trim() : null,
    zipSize: typeof body.zipSize === "number" ? body.zipSize : null,
    categoryId: typeof body.categoryId === "string" && body.categoryId.trim() ? body.categoryId.trim() : null,
    externalDownloadUrlRaw: typeof body.externalDownloadUrl === "string" ? body.externalDownloadUrl.trim() : "",
    removeVideo: Boolean(body.removeVideo),
  };
}

async function validateAndPrepareMetadata(
  auth: any,
  productType: "free" | "premium",
  cleanWhatsApp: string,
  youtubeUrl: string,
  pendingVideoPath: string | null,
  externalDownloadUrlRaw: string,
  metadataPayload: Record<string, any>
): Promise<{ externalDownloadUrl: string | null; metadataPayload: Record<string, any>; priceCents: number }> {
  const externalDownloadUrl = externalDownloadUrlRaw ? validateUp4EverUrl(externalDownloadUrlRaw) : null;
  if (externalDownloadUrlRaw && !externalDownloadUrl) {
    throw new Error("Invalid UP4EVER download URL. Use an HTTPS link on up-4ever.net or www.up-4ever.net.");
  }

  if (externalDownloadUrl) metadataPayload.external_download_url = externalDownloadUrl;
  if (youtubeUrl) metadataPayload.youtube_url = youtubeUrl;
  if (cleanWhatsApp) metadataPayload.whatsapp_number = cleanWhatsApp;

  if (pendingVideoPath) {
    if (!pendingVideoPath.startsWith(`pending-videos/${auth.vendor.id}/`)) {
      throw new Error("Invalid video storage path.");
    }
    if (!/\.(mp4|webm|mov)$/i.test(pendingVideoPath)) {
      throw new Error("Invalid video format. Only MP4, WebM, and MOV are allowed.");
    }
    metadataPayload.pending_video_path = pendingVideoPath;
  }

  let priceCents = 0;

  if (productType === "premium") {
    const parsedPrice = parseFloat(String(metadataPayload.price_cents ?? 0));
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      throw new Error("Please enter a valid price (greater than 0) for Premium software.");
    }
    if (!cleanWhatsApp || !/^[0-9]{7,15}$/.test(cleanWhatsApp)) {
      throw new Error("WhatsApp contact number (7-15 digits) is required for Premium software.");
    }
    priceCents = Math.round(parsedPrice * 100);
  } else {
    if (cleanWhatsApp && !/^[0-9]{7,15}$/.test(cleanWhatsApp)) {
      throw new Error("Please enter a valid international WhatsApp number (7-15 digits) or leave it empty.");
    }
  }

  return { externalDownloadUrl, metadataPayload, priceCents };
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

    const contentType = req.headers.get("content-type") || "";
    const isMultipart = contentType.includes("multipart/form-data");

    let body: any = {};
    let zipFile: File | null = null;

    if (isMultipart) {
      const formData = await req.formData();
      for (const [key, value] of formData.entries()) {
        if (key === "zipFile" && value instanceof File) {
          zipFile = value;
        } else {
          body[key] = value;
        }
      }
    } else {
      body = await req.json();
    }

    const {
      title,
      rawSlug,
      description,
      productType,
      currency,
      priceStr,
      rawWhatsApp,
      youtubeUrl,
      pendingVideoPath,
      thumbnailUrl,
      zipStoragePath,
      zipSize,
      categoryId,
      externalDownloadUrlRaw,
      removeVideo,
    } = parseJsonBody(body);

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

    // Duplicate submission protection for FREE products with ZIP upload
    // Use variables declared later to avoid redeclaration
    const isFreeEarly = productType === "free";
    const hasZipFileEarly = zipFile !== null;
    if (isFreeEarly && hasZipFileEarly) {
      if (!checkAndMarkSubmission(auth.vendor.id, cleanSlug, zipFile!.name)) {
        return NextResponse.json(
          { error: "Duplicate submission detected. Please wait a moment and try again." },
          { status: 409 }
        );
      }
    }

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

    const isFree = productType === "free";
    const hasExternalUrl = Boolean(externalDownloadUrlRaw);
    const hasZipFile = zipFile !== null;
    const hasZipPath = Boolean(zipStoragePath);

    if (isFree && !hasZipFile && !hasZipPath && !hasExternalUrl) {
      return NextResponse.json({ error: "At least one download source (ZIP package or UP4EVER link) is required for Free Download products." }, { status: 400 });
    }

    const metadataPayload: Record<string, any> = {};

    const { externalDownloadUrl, metadataPayload: validatedMetadata, priceCents } = await validateAndPrepareMetadata(
      auth,
      productType as "free" | "premium",
      cleanWhatsApp,
      youtubeUrl,
      pendingVideoPath,
      externalDownloadUrlRaw,
      metadataPayload
    );

    let up4everFileCode: string | null = null;
    let up4everPublicUrl: string | null = null;
    let finalZipStoragePath: string | null = null;
    let finalZipSize: number | null = null;

    if (isFree && hasZipFile) {
      if (!isUp4EverEnabled()) {
        return NextResponse.json({ error: "Free product ZIP upload is temporarily unavailable. Please try again later or provide an external UP4EVER link." }, { status: 503 });
      }

      if (!zipFile!.name.toLowerCase().endsWith(".zip")) {
        return NextResponse.json({ error: "Free product package must be a ZIP file." }, { status: 400 });
      }

      try {
        const result = await uploadToUp4Ever(zipFile!);
        up4everFileCode = result.fileCode;
        up4everPublicUrl = result.publicUrl;
        validatedMetadata.up4ever_file_code = up4everFileCode;
        validatedMetadata.up4ever_public_url = up4everPublicUrl;
      } catch (uploadErr: any) {
        console.error("Up4ever upload failed:", uploadErr);
        return NextResponse.json({ error: `File upload failed: ${uploadErr.message}` }, { status: 500 });
      }
    } else if (!isFree && hasZipPath) {
      finalZipStoragePath = zipStoragePath;
      finalZipSize = zipSize;
    } else if (isFree && hasZipPath) {
      finalZipStoragePath = zipStoragePath;
      finalZipSize = zipSize;
    }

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
          metadata: validatedMetadata,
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

    if (!isFree && finalZipStoragePath) {
      await auth.adminDb.database.from("software_releases").insert([
        {
          product_id: newProduct.id,
          version_str: "v1.0.0",
          storage_path: finalZipStoragePath,
          changelog: "Initial release package",
          file_size_bytes: finalZipSize,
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

    const contentType = req.headers.get("content-type") || "";
    const isMultipart = contentType.includes("multipart/form-data");

    let body: any = {};
    let zipFile: File | null = null;

    if (isMultipart) {
      const formData = await req.formData();
      for (const [key, value] of formData.entries()) {
        if (key === "zipFile" && value instanceof File) {
          zipFile = value;
        } else {
          body[key] = value;
        }
      }
    } else {
      body = await req.json();
    }

    const productId = typeof body.id === "string" ? body.id : "";

    if (!productId) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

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

    const {
      title,
      rawSlug,
      description,
      productType,
      currency,
      priceStr,
      rawWhatsApp,
      youtubeUrl,
      pendingVideoPath,
      removeVideo,
      thumbnailUrl,
      zipStoragePath,
      zipSize,
      categoryId,
      externalDownloadUrlRaw,
    } = parseJsonBody(body);

    const cleanSlug = rawSlug
      .toLowerCase()
      .replace(/[^a-z0-9\-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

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

    // Duplicate submission protection for FREE products with new ZIP upload
    // Use unique names to avoid conflict with later declarations
    const isFreePut = productType === "free";
    const hasZipFilePut = zipFile !== null;
    if (isFreePut && hasZipFilePut) {
      if (!checkAndMarkSubmission(auth.vendor.id, cleanSlug, zipFile!.name)) {
        return NextResponse.json(
          { error: "Duplicate submission detected. Please wait a moment and try again." },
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
      delete metadataPayload.youtube_url;
    }

    if (removeVideo) {
      delete metadataPayload.pending_video_path;
      delete metadataPayload.demo_video_path;
      delete metadataPayload.youtube_url;
    }

    const externalDownloadUrl = externalDownloadUrlRaw ? validateUp4EverUrl(externalDownloadUrlRaw) : null;
    if (externalDownloadUrlRaw !== undefined) {
      if (externalDownloadUrlRaw && !externalDownloadUrl) {
        return NextResponse.json({ error: "Invalid UP4EVER download URL. Use an HTTPS link on up-4ever.net or www.up-4ever.net." }, { status: 400 });
      }
      if (externalDownloadUrl) metadataPayload.external_download_url = externalDownloadUrl;
      else delete metadataPayload.external_download_url;
    }

    if (cleanWhatsApp) metadataPayload.whatsapp_number = cleanWhatsApp;
    else delete metadataPayload.whatsapp_number;

    const isFree = productType === "free";
    const hasExternalUrl = Boolean(externalDownloadUrlRaw);
    const hasZipFile = zipFile !== null;
    const hasZipPath = Boolean(zipStoragePath);

    if (isFree && !hasZipFile && !hasZipPath && !hasExternalUrl && !existingProd.metadata?.up4ever_file_code && !existingProd.metadata?.external_download_url) {
      return NextResponse.json({ error: "At least one download source (ZIP package or UP4EVER link) is required for Free Download products." }, { status: 400 });
    }

    let up4everFileCode: string | null = null;
    let up4everPublicUrl: string | null = null;
    let finalZipStoragePath: string | null = null;
    let finalZipSize: number | null = null;

    if (isFree && hasZipFile) {
      if (!isUp4EverEnabled()) {
        return NextResponse.json({ error: "Free product ZIP upload is temporarily unavailable. Please try again later or provide an external UP4EVER link." }, { status: 503 });
      }

      if (!zipFile!.name.toLowerCase().endsWith(".zip")) {
        return NextResponse.json({ error: "Free product package must be a ZIP file." }, { status: 400 });
      }

      try {
        const result = await uploadToUp4Ever(zipFile!);
        up4everFileCode = result.fileCode;
        up4everPublicUrl = result.publicUrl;
        metadataPayload.up4ever_file_code = up4everFileCode;
        metadataPayload.up4ever_public_url = up4everPublicUrl;
      } catch (uploadErr: any) {
        console.error("Up4ever upload failed:", uploadErr);
        return NextResponse.json({ error: `File upload failed: ${uploadErr.message}` }, { status: 500 });
      }
    } else if (!isFree && hasZipPath) {
      finalZipStoragePath = zipStoragePath;
      finalZipSize = zipSize;
    } else if (isFree && hasZipPath) {
      finalZipStoragePath = zipStoragePath;
      finalZipSize = zipSize;
    }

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

    if (!isFree && finalZipStoragePath) {
      await auth.adminDb.database
        .from("software_releases")
        .update({ is_active: false })
        .eq("product_id", productId);

      await auth.adminDb.database.from("software_releases").insert([
        {
          product_id: productId,
          version_str: "v1.0.1",
          storage_path: finalZipStoragePath,
          changelog: "Updated product release package",
          file_size_bytes: finalZipSize,
          is_active: true,
        },
      ]);
    }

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