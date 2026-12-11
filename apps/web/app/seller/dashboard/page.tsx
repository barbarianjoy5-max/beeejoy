"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useAuth, getClientAccessToken } from "../../../lib/auth-context";
import { insforge } from "../../../lib/insforge";
import { Product, Vendor, formatPrice } from "../../../lib/types";
import { getYouTubeEmbedUrl } from "../../../lib/youtube";
import { compressImageToWebP } from "../../../lib/image-compress";
import { validateDownloadUrl } from "../../../lib/download/url-validation";
import {
  Package,
  Upload,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileArchive,
  Image as ImageIcon,
  Edit2,
  ExternalLink,
  Video,
  MessageCircle,
  Store,
  Layers,
  UserCheck,
  Loader2,
  RefreshCw,
  Plus,
  Send,
  Eye,
  Check,
  X,
  ShieldCheck,
  Wallet,
  History,
  ArrowRightLeft,
  BookOpen,
  Info,
  ChevronDown,
  LayoutDashboard,
  TrendingUp,
  Banknote,
} from "lucide-react";
import Link from "next/link";

export default function SellerDashboardPage() {
  const { user, profile, vendor, isSeller, isAdmin, isLoading: authLoading, openAuthModal, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<"overview" | "products" | "upload" | "profile" | "withdraw" | "withdrawal-history" | "transactions" | "earning-log">("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Withdraw & Financial State
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawMethod, setWithdrawMethod] = useState<"bkash" | "nagad" | "bank">("bkash");
  const [withdrawAccount, setWithdrawAccount] = useState("");
  const [withdrawAccountDetails, setWithdrawAccountDetails] = useState("");
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const [financialSummary, setFinancialSummary] = useState<{
    totalEarnedBdt: string;
    paidOutBdt: string;
    reservedBdt: string;
    pendingBdt: string;
    approvedBdt: string;
    availableBdt: string;
    pendingCount: number;
  }>({
    totalEarnedBdt: "0.00",
    paidOutBdt: "0.00",
    reservedBdt: "0.00",
    pendingBdt: "0.00",
    approvedBdt: "0.00",
    availableBdt: "0.00",
    pendingCount: 0,
  });
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loadingWithdrawals, setLoadingWithdrawals] = useState(false);
  const [withdrawFeedback, setWithdrawFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Seller products state
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Active product count & membership product limit
  const activeProductCount = products.filter(
    (p) => p.status === "published" || p.status === "pending_review"
  ).length;
  const productLimit = typeof vendor?.product_limit === "number" ? vendor.product_limit : 5;
  const isAtProductLimit = activeProductCount >= productLimit;

  // Application form state (for non-sellers)
  const [applyStoreName, setApplyStoreName] = useState("");
  const [applySlug, setApplySlug] = useState("");
  const [applyBio, setApplyBio] = useState("");

  // Product upload/edit form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productTitle, setProductTitle] = useState("");
  const [productSlug, setProductSlug] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productType, setProductType] = useState<"free" | "premium">("free");
  const [productCategoryId, setProductCategoryId] = useState("");
  const [categories, setCategories] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [productCurrency, setProductCurrency] = useState<"BDT" | "USD">("BDT");
  const [productPrice, setProductPrice] = useState("999");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [videoMode, setVideoMode] = useState<"none" | "youtube" | "upload">("none");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number | null>(null);
  const [existingPendingVideoPath, setExistingPendingVideoPath] = useState<string | null>(null);
  const [existingPublishedVideoUrl, setExistingPublishedVideoUrl] = useState<string | null>(null);
  const [signedPreviewUrl, setSignedPreviewUrl] = useState<string | null>(null);
  const [loadingPreviewUrl, setLoadingPreviewUrl] = useState(false);
  const [removeExistingVideo, setRemoveExistingVideo] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipUploadProgress, setZipUploadProgress] = useState<number | null>(null);
  const [externalDownloadUrl, setExternalDownloadUrl] = useState("");
  const [existingThumbnailUrl, setExistingThumbnailUrl] = useState<string | null>(null);

  // Live structural check (HTTPS, credentials, private hosts, malformed URLs) so
  // the seller sees a problem before submitting. Host approval is decided by the
  // API, which also knows the admin-managed hosts, so an unapproved-but-valid
  // host is only warned about here, never blocked client-side.
  const externalUrlCheck = useMemo(
    () => (externalDownloadUrl.trim() ? validateDownloadUrl(externalDownloadUrl) : null),
    [externalDownloadUrl]
  );

  // Profile edit state
  const [profileStoreName, setProfileStoreName] = useState("");
  const [profileSlug, setProfileSlug] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileCoverUrl, setProfileCoverUrl] = useState("");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [removeCover, setRemoveCover] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  // Membership payment state
  const [membershipLoading, setMembershipLoading] = useState<string | null>(null);
  const [membershipError, setMembershipError] = useState<string | null>(null);
  const [membershipPlans, setMembershipPlans] = useState<any[]>([]);
  const [membershipGlobalRules, setMembershipGlobalRules] = useState<{ free_basic_on_registration?: boolean }>({});

  const loadMembershipPlans = useCallback(async () => {
    try {
      const res = await fetch("/api/membership/plans");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.plans)) {
          setMembershipPlans(data.plans);
        }
        if (data.global_rules && typeof data.global_rules === "object") {
          setMembershipGlobalRules(data.global_rules);
        }
      }
    } catch (err) {
      console.warn("Could not load membership plans:", err);
    }
  }, []);

  // Membership status summary (Stage 4.6)
  const membershipExpiryDate = vendor?.membership_expires_at
    ? new Date(vendor.membership_expires_at)
    : null;
  const hasActivePaidTerm = Boolean(
    membershipExpiryDate &&
      !isNaN(membershipExpiryDate.getTime()) &&
      membershipExpiryDate.getTime() > Date.now()
  );
  const freeBasicRaw =
    vendor?.free_basic_status ||
    (vendor?.payout_info && typeof vendor.payout_info === "object"
      ? vendor.payout_info.free_basic_status
      : null) ||
    "inherit";
  const freeBasicEligible =
    freeBasicRaw === "granted"
      ? true
      : freeBasicRaw === "revoked"
      ? false
      : membershipGlobalRules.free_basic_on_registration ?? true;
  const isCustomPlan = vendor?.membership_plan === "custom";
  const membershipDisplayState: "custom" | "active_paid" | "free_basic_active" | "membership_required" =
    isCustomPlan
      ? "custom"
      : hasActivePaidTerm
      ? "active_paid"
      : freeBasicEligible
      ? "free_basic_active"
      : "membership_required";
  const fmtDate = (d: Date | null | undefined) =>
    d && !isNaN(d.getTime())
      ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      : "—";

  const startMembershipCheckout = async (plan: "basic" | "premium" | "pro") => {
    if (!user) return;
    setMembershipError(null);
    setMembershipLoading(plan);
    try {
      const token = await getClientAccessToken();
      const res = await fetch("/api/membership/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (!res.ok || !data.payment_url) {
        throw new Error(data?.error || "Could not start membership payment.");
      }
      window.location.href = data.payment_url;
    } catch (err: any) {
      setMembershipError(err?.message || "Membership checkout failed.");
      setMembershipLoading(null);
    }
  };

  // Load seller's products
  const loadSellerProducts = useCallback(async () => {
    if (!user) return;
    setLoadingProducts(true);
    setFeedback(null);
    try {
      const token = await getClientAccessToken();
      const res = await fetch("/api/seller/products", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load products");
      setProducts(data.products || []);
    } catch (err: any) {
      console.warn("Error loading seller products:", err);
    } finally {
      setLoadingProducts(false);
    }
  }, [user]);

  // Load seller's financial data and withdrawals
  const loadWithdrawals = useCallback(async () => {
    if (!user) return;
    setLoadingWithdrawals(true);
    try {
      const token = await getClientAccessToken();
      const res = await fetch("/api/seller/withdrawals", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.summary) setFinancialSummary(data.summary);
        if (Array.isArray(data.withdrawals)) setWithdrawals(data.withdrawals);
      }
    } catch (err: any) {
      console.warn("Error loading withdrawals:", err);
    } finally {
      setLoadingWithdrawals(false);
    }
  }, [user]);

  // Submit new withdrawal request
  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawFeedback(null);

    const amountNum = Number(withdrawAmount);
    if (!withdrawAmount || isNaN(amountNum) || amountNum <= 0) {
      setWithdrawFeedback({ type: "error", message: "Please enter a valid positive withdrawal amount." });
      return;
    }

    const availableNum = Number(financialSummary.availableBdt);
    if (amountNum > availableNum) {
      setWithdrawFeedback({
        type: "error",
        message: `Requested amount (${amountNum.toFixed(2)} BDT) exceeds your available balance (${financialSummary.availableBdt} BDT).`,
      });
      return;
    }

    if (!withdrawAccount.trim()) {
      setWithdrawFeedback({
        type: "error",
        message: withdrawMethod === "bank" ? "Please provide your bank account number." : "Please provide your mobile number.",
      });
      return;
    }

    setSubmittingWithdraw(true);
    try {
      const token = await getClientAccessToken();
      const res = await fetch("/api/seller/withdrawals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount: amountNum,
          paymentMethod: withdrawMethod,
          accountNumber: withdrawAccount.trim(),
          accountDetails: withdrawAccountDetails.trim() ? { details: withdrawAccountDetails.trim() } : {},
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit withdrawal request.");
      }

      setWithdrawFeedback({
        type: "success",
        message: `Withdrawal request of ${amountNum.toFixed(2)} BDT submitted successfully!`,
      });
      setWithdrawAmount("");
      setWithdrawAccount("");
      setWithdrawAccountDetails("");
      await loadWithdrawals();
    } catch (err: any) {
      setWithdrawFeedback({
        type: "error",
        message: err?.message || "Failed to submit withdrawal request.",
      });
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  // Sync profile edit form with vendor data
  useEffect(() => {
    if (vendor) {
      setProfileStoreName(vendor.store_name);
      setProfileSlug(vendor.slug);
      setProfileBio(vendor.bio || "");
      setProfileCoverUrl(vendor.cover_url || "");
      setProfileAvatarUrl((profile?.avatar_url || vendor.avatar_url) || "");
      setRemoveAvatar(false);
      setRemoveCover(false);
    } else if (isAdmin) {
      // The admin owns no vendor record, so its picture comes straight from
      // profiles.avatar_url. The store fields stay vendor-only.
      setProfileAvatarUrl(profile?.avatar_url || "");
      setRemoveAvatar(false);
    }
  }, [vendor, profile, isAdmin]);

  useEffect(() => {
    if (isSeller) {
      loadSellerProducts();
      loadMembershipPlans();
      loadWithdrawals();
    }
  }, [isSeller, loadSellerProducts, loadMembershipPlans, loadWithdrawals]);

  // Load software categories for the product form (public read policy)
  useEffect(() => {
    if (!isSeller) return;
    (async () => {
      try {
        const { data } = await insforge.database
          .from("categories")
          .select("id, name, slug")
          .order("display_order", { ascending: true });
        if (Array.isArray(data)) setCategories(data as any);
      } catch {
        // categories are optional for the form
      }
    })();
  }, [isSeller]);

  // Auto-slug generator for new product
  const handleProductTitleChange = (val: string) => {
    setProductTitle(val);
    if (!editingProductId) {
      const generatedSlug = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      setProductSlug(generatedSlug);
    }
  };

  // Auto-slug generator for application
  const handleApplyStoreNameChange = (val: string) => {
    setApplyStoreName(val);
    const generatedSlug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    setApplySlug(generatedSlug);
  };

  // Image select
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // Cover image select with validation
  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setFeedback({ type: "error", message: "Please select a valid image file (PNG, JPG, WebP)." });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setFeedback({ type: "error", message: "Cover image size cannot exceed 5MB." });
        return;
      }
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
      setRemoveCover(false);
    }
  };

  // Avatar image select with validation
  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setFeedback({ type: "error", message: "Please select a valid image file (PNG, JPG, WebP)." });
        return;
      }
      if (file.size > 3 * 1024 * 1024) {
        setFeedback({ type: "error", message: "Profile picture size cannot exceed 3MB." });
        return;
      }
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
      setRemoveAvatar(false);
    }
  };

  // Reset product upload form
  const resetProductForm = () => {
    setEditingProductId(null);
    setProductTitle("");
    setProductSlug("");
    setProductDescription("");
    setProductType("free");
    setProductCategoryId("");
    setProductCurrency("BDT");
    setProductPrice("999");
    setWhatsappNumber("");
    setVideoMode("none");
    setYoutubeUrl("");
    setVideoFile(null);
    setVideoUploadProgress(null);
    setExistingPendingVideoPath(null);
    setExistingPublishedVideoUrl(null);
    setSignedPreviewUrl(null);
    setRemoveExistingVideo(false);
    setImageFile(null);
    setImagePreview(null);
    setZipFile(null);
    setZipUploadProgress(null);
    setExistingThumbnailUrl(null);
    setExternalDownloadUrl("");
  };

  // Start edit product
  const startEditProduct = async (prod: Product) => {
    setEditingProductId(prod.id);
    setProductTitle(prod.title);
    setProductSlug(prod.slug);
    setProductDescription(prod.description || "");
    setProductType(prod.product_type === "premium" ? "premium" : "free");
    setProductCategoryId(prod.category_id || "");
    setProductCurrency((prod.currency === "USD" ? "USD" : "BDT"));
    setProductPrice((prod.price_cents / 100).toString());
    setWhatsappNumber(prod.metadata?.whatsapp_number || "");
    
    const yt = prod.metadata?.youtube_url || "";
    const pendingVid = prod.metadata?.pending_video_path || null;
    const pubVid = prod.metadata?.demo_video_path || null;

    setYoutubeUrl(yt);
    setExistingPendingVideoPath(pendingVid);
    setExistingPublishedVideoUrl(pubVid);
    setSignedPreviewUrl(null);
    setRemoveExistingVideo(false);
    setVideoFile(null);
    setVideoUploadProgress(null);

    if (yt) {
      setVideoMode("youtube");
    } else if (pendingVid || pubVid) {
      setVideoMode("upload");
      if (pendingVid) {
        // Fetch secure preview for pending private video
        fetchSignedPreview(prod.id, pendingVid);
      }
    } else {
      setVideoMode("none");
    }

    setExistingThumbnailUrl(prod.thumbnail_url);
    setImageFile(null);
    setImagePreview(null);
    setZipFile(null);
    setZipUploadProgress(null);
    // Pre-fill the existing link: the PUT handler rewrites the field from the
    // form, so leaving it blank used to silently drop a working download link.
    setExternalDownloadUrl(
      prod.metadata?.external_download_url || prod.metadata?.up4ever_public_url || ""
    );
    setActiveTab("upload");
  };

  const fetchSignedPreview = async (productId?: string, path?: string) => {
    try {
      setLoadingPreviewUrl(true);
      const token = await getClientAccessToken();
      const params = new URLSearchParams();
      if (productId) params.set("productId", productId);
      if (path) params.set("path", path);

      const res = await fetch(`/api/seller/video-preview?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.previewUrl) {
        setSignedPreviewUrl(data.previewUrl);
      }
    } catch (e) {
      console.warn("Failed to load signed preview URL", e);
    } finally {
      setLoadingPreviewUrl(false);
    }
  };

  // Handle seller application submission
  const handleApplySeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setActionLoading("apply");
    setFeedback(null);

    try {
      const token = await getClientAccessToken();
      const res = await fetch("/api/seller/apply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          storeName: applyStoreName,
          slug: applySlug,
          bio: applyBio,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit application");

      setFeedback({ type: "success", message: data.message });
      await refreshProfile();
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    } finally {
      setActionLoading(null);
    }
  };

  // Handle product save (Create or Edit)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isSeller) return;
    setActionLoading("save_product");
    setFeedback(null);
    setZipUploadProgress(null);

    try {
      const cleanSlug = productSlug.trim().toLowerCase();
      if (!cleanSlug) throw new Error("Product slug is required.");
      if (!productTitle.trim()) throw new Error("Product name is required.");

      const isFree = productType === "free";
      const hasZipFile = zipFile !== null;

      // Validate FREE product ZIP file type
      if (isFree && hasZipFile && !zipFile!.name.toLowerCase().endsWith(".zip")) {
        throw new Error("Free product package must be a .zip file.");
      }

      let finalThumbnailUrl = existingThumbnailUrl;

      // 1. Upload thumbnail image to public-assets bucket if a new file was chosen.
      // Compressed client-side to WebP (max 1200px) to reduce egress; falls
      // back to the original file when compression is unavailable.
      if (imageFile) {
        const uploadFile = await compressImageToWebP(imageFile, { maxWidth: 1200 });
        const imgExt = uploadFile.name.split(".").pop() || "png";
        const imgPath = `thumbnails/${cleanSlug}-${Date.now()}.${imgExt}`;
        const uploadRes = await insforge.storage.from("public-assets").upload(imgPath, uploadFile);
        if (uploadRes.error) {
          throw new Error(`Thumbnail upload failed: ${uploadRes.error.message}`);
        }
        const { data: urlData } = insforge.storage.from("public-assets").getPublicUrl(imgPath);
        finalThumbnailUrl = urlData?.publicUrl || null;
      }

      // 2. Handle ZIP file based on product type
      let zipStoragePath: string | null = null;
      let zipSize: number | null = null;

      if (!isFree && hasZipFile) {
        // PREMIUM: upload to software-packages bucket (existing behavior)
        const pkgExt = zipFile!.name.split(".").pop() || "zip";
        const pkgPath = `releases/${cleanSlug}-${Date.now()}.${pkgExt}`;
        const pkgUpload = await insforge.storage.from("software-packages").upload(pkgPath, zipFile!);
        if (pkgUpload.error) {
          throw new Error(`Software package upload failed: ${pkgUpload.error.message}`);
        }
        zipStoragePath = pkgPath;
        zipSize = zipFile!.size;
      }
      // For FREE products with zipFile: we send the file directly via multipart/form-data
      // The server will handle Up4ever upload. Do NOT upload to software-packages.

      // 3. Upload Demo Video to private software-packages bucket if a new video file was selected
      let pendingVideoPath: string | null = existingPendingVideoPath;
      if (videoMode === "upload" && videoFile) {
        if (!vendor) throw new Error("Vendor profile missing");
        const vidExt = videoFile.name.split(".").pop() || "mp4";
        const vidPath = `pending-videos/${vendor.id}/${cleanSlug}-${Date.now()}.${vidExt}`;
        setVideoUploadProgress(10);
        
        const vidUpload = await insforge.storage.from("software-packages").upload(vidPath, videoFile);
        if (vidUpload.error) {
          throw new Error(`Video upload failed: ${vidUpload.error.message}`);
        }
        setVideoUploadProgress(100);

        // Clean up previous pending video if replacing with a new one
        if (existingPendingVideoPath && existingPendingVideoPath !== vidPath) {
          insforge.storage.from("software-packages").remove([existingPendingVideoPath]).catch(() => {});
        }
        pendingVideoPath = vidPath;
      }

      // If user switched to YouTube or None and had a pending video staged, remove the staged file
      if ((videoMode === "youtube" || videoMode === "none") && existingPendingVideoPath) {
        insforge.storage.from("software-packages").remove([existingPendingVideoPath]).catch(() => {});
      }

      const token = await getClientAccessToken();
      const endpoint = "/api/seller/products";
      const method = editingProductId ? "PUT" : "POST";

      // For FREE products with zipFile, send as multipart/form-data
      // For all other cases, send as JSON
      const isMultipart = isFree && hasZipFile;

      let res: Response;
      if (isMultipart) {
        const formData = new FormData();
        formData.append("title", productTitle.trim());
        formData.append("slug", cleanSlug);
        formData.append("description", productDescription.trim());
        formData.append("productType", productType);
        formData.append("categoryId", productCategoryId || "");
        formData.append("currency", productCurrency);
        formData.append("price", productPrice);
        formData.append("whatsappNumber", whatsappNumber);
        formData.append("youtubeUrl", videoMode === "youtube" ? youtubeUrl.trim() : "");
        formData.append("pendingVideoPath", videoMode === "upload" ? (pendingVideoPath || "") : "");
        formData.append("removeVideo", String(videoMode === "none" && (existingPendingVideoPath || existingPublishedVideoUrl)));
        formData.append("thumbnailUrl", finalThumbnailUrl || "");
        formData.append("externalDownloadUrl", externalDownloadUrl.trim());
        if (editingProductId) {
          formData.append("id", editingProductId);
        }
        formData.append("zipFile", zipFile!);

        // Track upload progress (simulated since we can't easily track multipart progress)
        setZipUploadProgress(10);
        // Note: Real progress tracking would require XMLHttpRequest or a library
        // For now we show indeterminate progress

        res = await fetch(endpoint, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });

        setZipUploadProgress(100);
      } else {
        res = await fetch(endpoint, {
          method,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            id: editingProductId || undefined,
            title: productTitle.trim(),
            slug: cleanSlug,
            description: productDescription.trim(),
            productType,
            categoryId: productCategoryId || null,
            currency: productCurrency,
            price: productPrice,
            whatsappNumber,
            youtubeUrl: videoMode === "youtube" ? youtubeUrl.trim() : "",
            pendingVideoPath: videoMode === "upload" ? pendingVideoPath : null,
            removeVideo: videoMode === "none" && (existingPendingVideoPath || existingPublishedVideoUrl),
            thumbnailUrl: finalThumbnailUrl,
            zipStoragePath,
            zipSize,
            externalDownloadUrl: externalDownloadUrl.trim(),
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save product");

      setFeedback({
        type: "success",
        message: data.message || "Product submitted for Admin review!",
      });

      resetProductForm();
      setActiveTab("products");
      await loadSellerProducts();
    } catch (err: any) {
      console.error("Save product error:", err);
      setFeedback({ type: "error", message: err.message || "Failed to save product" });
    } finally {
      setActionLoading(null);
      setZipUploadProgress(null);
    }
  };

  // Handle seller profile update
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isSeller) return;
    setActionLoading("update_profile");
    setFeedback(null);
    setUploadProgress(null);

    try {
      let finalCoverUrl: string | null = removeCover ? null : (profileCoverUrl || null);
      let finalAvatarUrl: string | null = removeAvatar ? null : (profileAvatarUrl || null);

      // Upload avatar if new file chosen (compressed to ~512px WebP)
      if (avatarFile) {
        setUploadProgress("Uploading profile picture…");
        const uploadFile = await compressImageToWebP(avatarFile, { maxWidth: 512 });
        const ext = uploadFile.name.split(".").pop() || "png";
        const path = `avatars/${vendor?.id || "seller"}-${Date.now()}.${ext}`;
        const { error } = await insforge.storage.from("public-assets").upload(path, uploadFile);
        if (error) throw new Error(`Avatar upload failed: ${error.message}`);
        const { data: urlData } = insforge.storage.from("public-assets").getPublicUrl(path);
        finalAvatarUrl = urlData?.publicUrl || null;
      }

      // Upload cover if new file chosen (compressed to max 1600px WebP)
      if (coverFile) {
        setUploadProgress("Uploading cover photo…");
        const uploadFile = await compressImageToWebP(coverFile, { maxWidth: 1600 });
        const ext = uploadFile.name.split(".").pop() || "png";
        const path = `covers/${vendor?.slug || "seller"}-${Date.now()}.${ext}`;
        const { error } = await insforge.storage.from("public-assets").upload(path, uploadFile);
        if (error) throw new Error(`Cover upload failed: ${error.message}`);
        const { data: urlData } = insforge.storage.from("public-assets").getPublicUrl(path);
        finalCoverUrl = urlData?.publicUrl || null;
      }

      setUploadProgress("Saving profile…");
      const token = await getClientAccessToken();
      const res = await fetch("/api/seller/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          storeName: profileStoreName,
          slug: profileSlug,
          bio: profileBio,
          coverUrl: finalCoverUrl,
          avatarUrl: finalAvatarUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update profile");

      setFeedback({ type: "success", message: "Profile updated successfully!" });
      setAvatarFile(null);
      setCoverFile(null);
      setCoverPreview(null);
      setAvatarPreview(null);
      setRemoveAvatar(false);
      setRemoveCover(false);
      await refreshProfile();
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Failed to update profile" });
    } finally {
      setActionLoading(null);
      setUploadProgress(null);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
      </div>
    );
  }

  // Not signed in
  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mb-6">
          <Store className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-white">Sign In Required</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in or create an account to access the BEEEJOY Seller Dashboard or apply to become a seller.
        </p>
        <button
          onClick={() => openAuthModal("signin")}
          className="mt-6 rounded-xl bg-amber-500 px-6 py-3 text-xs font-bold text-zinc-950 hover:bg-amber-400 shadow-md shadow-amber-500/20 transition-all"
        >
          Sign In Now
        </button>
      </div>
    );
  }

  // Customer has applied, but status is pending
  if (vendor?.status === "pending" && !isSeller) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-6">
          <Clock className="h-7 w-7 animate-pulse" />
        </div>
        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-400">
          Pending Admin Review
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-white">Application Under Review</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Your seller application for <span className="font-semibold text-white">"{vendor.store_name}"</span> (
          <code className="text-amber-400">@{vendor.slug}</code>) has been submitted and is currently being reviewed by
          the BEEEJOY admin team.
        </p>
        <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs text-zinc-400">
          Once approved, you will be able to upload your software, manage your products, and set up your public seller
          profile.
        </div>
        <button
          onClick={() => refreshProfile()}
          className="mt-6 inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white hover:border-zinc-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Status</span>
        </button>
      </div>
    );
  }

  // Suspended seller
  if (vendor?.status === "suspended" && !isSeller) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 mb-6">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-white">Seller Account Suspended</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Your seller access has been suspended by the administrator. Please contact BEEEJOY support for more
          information.
        </p>
      </div>
    );
  }

  // Customer has not applied yet: Show Seller Application form
  if (!isSeller && !vendor) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div className="text-center mb-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mb-4">
            <Store className="h-6 w-6" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Creator Marketplace</span>
          <h1 className="mt-2 text-3xl font-extrabold text-white">Apply to Become a Seller</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Publish your Adobe Illustrator extensions and software tools on BEEEJOY. Submit a quick application to get
            started.
          </p>
        </div>

        {feedback && (
          <div
            className={`mb-6 p-4 rounded-xl text-xs flex items-center gap-2.5 border ${
              feedback.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : "bg-rose-500/10 border-rose-500/30 text-rose-400"
            }`}
          >
            {feedback.type === "success" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}

        <form onSubmit={handleApplySeller} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8 space-y-6">
          <div>
            <label className="block text-xs font-bold uppercase text-zinc-400 mb-2">
              Store / Seller Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              value={applyStoreName}
              onChange={(e) => handleApplyStoreNameChange(e.target.value)}
              placeholder="e.g. Joy Script Studio"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-zinc-400 mb-2">
              Store Username / URL Slug <span className="text-rose-400">*</span>
            </label>
            <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-zinc-400">
              <span className="select-none text-zinc-500">beeejoy.com/seller/</span>
              <input
                type="text"
                required
                value={applySlug}
                onChange={(e) => setApplySlug(e.target.value)}
                placeholder="joy-scripts"
                className="w-full bg-transparent text-white placeholder-zinc-500 focus:outline-none ml-1 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-zinc-400 mb-2">
              Short Bio <span className="text-zinc-500 font-normal">(Optional)</span>
            </label>
            <textarea
              rows={3}
              value={applyBio}
              onChange={(e) => setApplyBio(e.target.value)}
              placeholder="Tell customers about the software, CEP plugins, or automation scripts you build..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={actionLoading === "apply"}
            className="w-full rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400 transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-50"
          >
            {actionLoading === "apply" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Submit Seller Application</span>
          </button>
        </form>
      </div>
    );
  }

  // --- APPROVED SELLER DASHBOARD ---
  const publishedCount = products.filter((p) => p.status === "published").length;
  const pendingCount = products.filter((p) => p.status === "pending_review").length;
  const draftCount = products.filter((p) => p.status === "draft").length;

  // Navigation structure matching Admin Dashboard
  const sellerNavGroups: {
    label: string;
    items: { key: typeof activeTab; label: string; Icon: any; badge?: string | number }[];
  }[] = [
    {
      label: "Overview",
      items: [
        { key: "overview", label: "Dashboard", Icon: LayoutDashboard },
        { key: "profile", label: "Store Profile", Icon: Store },
      ],
    },
    {
      label: "Product Catalog",
      items: [
        { key: "products", label: "My Products", Icon: Package, badge: products.length },
        { key: "upload", label: editingProductId ? "Edit Product" : "Upload Product", Icon: Upload },
      ],
    },
    {
      label: "Finances & Payouts",
      items: [
        { key: "withdraw", label: "Withdraw Earnings", Icon: Wallet },
        {
          key: "withdrawal-history",
          label: "Withdrawal History",
          Icon: History,
          badge: financialSummary.pendingCount > 0 ? `${financialSummary.pendingCount} pending` : undefined,
        },
        { key: "transactions", label: "Transactions", Icon: ArrowRightLeft },
        { key: "earning-log", label: "Earning Log", Icon: BookOpen },
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      {/* Top Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-800 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-400">
            <Store className="h-3.5 w-3.5" />
            <span>Verified Seller Store</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl flex items-center gap-2">
            <span>{vendor?.store_name}</span>
          </h1>
          <p className="mt-1.5 text-xs text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Storefront: <Link href={`/seller/${vendor?.slug}`} target="_blank" className="font-mono text-amber-400 hover:underline">/seller/{vendor?.slug}</Link></span>
            <span>&bull;</span>
            <span>Plan: <span className="font-semibold text-amber-400 uppercase">{vendor?.membership_plan || "basic"}</span></span>
            <span>&bull;</span>
            <span className="font-mono text-zinc-400">{user?.email}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/seller/${vendor?.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2 text-xs font-semibold text-zinc-300 shadow-sm transition-all hover:border-amber-500/50 hover:text-white"
          >
            <Eye className="h-3.5 w-3.5 text-amber-400" />
            <span>Public Store</span>
            <ExternalLink className="h-3 w-3 text-zinc-500" />
          </Link>
          <button
            onClick={() => {
              if (isAtProductLimit) {
                setFeedback({
                  type: "error",
                  message: `Product upload limit reached (${activeProductCount}/${productLimit} products). Upgrade your plan to list more products.`,
                });
                return;
              }
              resetProductForm();
              setActiveTab("upload");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950 shadow-md shadow-amber-500/20 transition-all hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Upload Product</span>
          </button>
          <button
            onClick={() => {
              loadSellerProducts();
              loadWithdrawals();
              loadMembershipPlans();
            }}
            disabled={loadingProducts || loadingWithdrawals}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 shadow-sm transition-all hover:border-zinc-700 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingProducts || loadingWithdrawals ? "animate-spin text-amber-400" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Trigger Bar */}
      <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
        <button
          onClick={() => setMobileDrawerOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 shadow-sm"
        >
          <LayoutDashboard className="h-3.5 w-3.5 text-amber-400" />
          <span>Menu: <strong className="text-white capitalize">{activeTab.replace("-", " ")}</strong></span>
        </button>
        <div className="text-xs text-zinc-400 font-medium">
          Available: <span className="font-bold text-amber-400">{financialSummary.availableBdt} BDT</span>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={() => setMobileDrawerOpen(false)}>
          <div className="h-full w-72 overflow-y-auto bg-zinc-900 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
              <span className="text-sm font-bold text-white">Seller Menu</span>
              <button
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 hover:text-white"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick balance in mobile drawer */}
            <div className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Available Balance</span>
              <p className="mt-1 text-lg font-black text-white">৳{financialSummary.availableBdt} BDT</p>
              <button
                onClick={() => {
                  setActiveTab("withdraw");
                  setMobileDrawerOpen(false);
                }}
                className="mt-2 w-full rounded-lg bg-amber-500/10 border border-amber-500/30 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
              >
                Withdraw Now
              </button>
            </div>

            <div className="space-y-4">
              {sellerNavGroups.map((group) => (
                <div key={group.label}>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {group.label}
                  </p>
                  <div className="space-y-1">
                    {group.items.map(({ key, label, Icon, badge }) => (
                      <button
                        key={key}
                        onClick={() => {
                          setActiveTab(key);
                          setMobileDrawerOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          activeTab === key
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                            : "text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{label}</span>
                        {badge ? (
                          <span className="ml-auto rounded-full bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[9px] font-bold text-amber-400">
                            {badge}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className={`hidden lg:block shrink-0 ${sidebarCollapsed ? "lg:w-16" : "lg:w-60"} lg:sticky lg:top-6 lg:self-start transition-all duration-200`}>
          <nav className="flex flex-col gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3 shadow-sm">
            {!sidebarCollapsed && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Available Balance</span>
                <p className="mt-1 text-lg font-black text-white">৳{financialSummary.availableBdt}</p>
                <button
                  onClick={() => setActiveTab("withdraw")}
                  className="mt-2 w-full rounded-lg bg-amber-500/10 border border-amber-500/30 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
                >
                  Withdraw Now
                </button>
              </div>
            )}

            {sellerNavGroups.map((group) => (
              <div key={group.label}>
                {!sidebarCollapsed && (
                  <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    {group.label}
                  </p>
                )}
                <div className="space-y-1">
                  {group.items.map(({ key, label, Icon, badge }) => (
                    <button
                      key={key}
                      onClick={() => setActiveTab(key)}
                      title={sidebarCollapsed ? label : undefined}
                      className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                        activeTab === key
                          ? "bg-amber-500/10 text-amber-400 border border-amber-500/30 shadow-sm shadow-amber-500/5"
                          : "text-zinc-400 hover:bg-zinc-800/60 hover:text-white"
                      } ${sidebarCollapsed ? "justify-center px-2" : ""}`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${activeTab === key ? "text-amber-400" : "text-zinc-500 group-hover:text-zinc-300"}`} />
                      {!sidebarCollapsed && (
                        <>
                          <span className="truncate">{label}</span>
                          {badge ? (
                            <span className="ml-auto rounded-full bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                              {badge}
                            </span>
                          ) : null}
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className="pt-2 border-t border-zinc-800">
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-1.5 text-[11px] text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/40 transition-colors"
              >
                <span>{sidebarCollapsed ? "→" : "← Collapse"}</span>
              </button>
            </div>
          </nav>
        </aside>

        {/* Content Area */}
        <main className="min-w-0 flex-1">
          {/* Feedback banner */}
          {feedback && (
            <div
              className={`mb-6 p-4 rounded-xl text-xs flex items-center justify-between border ${
                feedback.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-400"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {feedback.type === "success" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                <span>{feedback.message}</span>
              </div>
              <button onClick={() => setFeedback(null)} className="text-zinc-500 hover:text-white text-xs">
                &times;
              </button>
            </div>
          )}

          {/* 1. OVERVIEW TAB */}
          {activeTab === "overview" && (
            <div className="space-y-8">
              {/* Section Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Store Dashboard</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Performance overview, software catalog summary, and seller membership.
                  </p>
                </div>
                <button
                  onClick={() => {
                    loadSellerProducts();
                    loadWithdrawals();
                    loadMembershipPlans();
                  }}
                  disabled={loadingProducts || loadingWithdrawals}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 transition-all disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingProducts || loadingWithdrawals ? "animate-spin text-amber-400" : ""}`} />
                  <span>Refresh Stats</span>
                </button>
              </div>

              {/* KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div
                  onClick={() => setActiveTab("withdraw")}
                  className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 cursor-pointer hover:border-amber-500/60 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">Available for Payout</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 group-hover:scale-105 transition-transform">
                      <Wallet className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-4 text-2xl font-extrabold tracking-tight text-white">
                    ৳{financialSummary.availableBdt} <span className="text-xs font-semibold text-amber-400/80">BDT</span>
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-400 flex items-center justify-between">
                    <span>Ready to withdraw</span>
                    <span className="text-amber-400 font-semibold group-hover:underline">Withdraw →</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Gross Sales Earnings</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400">
                      <TrendingUp className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-4 text-2xl font-extrabold tracking-tight text-white">
                    ৳{financialSummary.totalEarnedBdt} <span className="text-xs font-semibold text-zinc-400">BDT</span>
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">Completed BDT orders</p>
                </div>

                <div
                  onClick={() => setActiveTab("products")}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 cursor-pointer hover:border-zinc-700 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Live & Published</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 group-hover:scale-105 transition-transform">
                      <Package className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-4 text-2xl font-extrabold tracking-tight text-emerald-400">
                    {publishedCount} <span className="text-xs font-semibold text-zinc-400">/ {productLimit}</span>
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-400 flex items-center justify-between">
                    <span>Visible on storefront</span>
                    <span className="text-zinc-400 font-semibold group-hover:underline">View All →</span>
                  </p>
                </div>

                <div
                  onClick={() => setActiveTab("products")}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 cursor-pointer hover:border-zinc-700 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Pending Review</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 group-hover:scale-105 transition-transform">
                      <Clock className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-4 text-2xl font-extrabold tracking-tight text-amber-300">
                    {pendingCount} <span className="text-xs font-semibold text-zinc-400">items</span>
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {draftCount > 0 ? `${draftCount} drafts in progress` : "Awaiting admin check"}
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">Quick Actions</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    onClick={() => {
                      if (isAtProductLimit) {
                        setFeedback({
                          type: "error",
                          message: `Product upload limit reached (${activeProductCount}/${productLimit} products). Upgrade your plan to list more products.`,
                        });
                        return;
                      }
                      resetProductForm();
                      setActiveTab("upload");
                    }}
                    className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-left hover:border-amber-500/40 hover:bg-zinc-900/70 transition-all group"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-amber-400 group-hover:border-amber-500/40 group-hover:scale-105 transition-all">
                      <Plus className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Upload Product</p>
                      <p className="text-[11px] text-zinc-500">Publish a new script or tool</p>
                    </div>
                  </button>

                  <button
                    onClick={() => setActiveTab("withdraw")}
                    className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-left hover:border-amber-500/40 hover:bg-zinc-900/70 transition-all group"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-amber-400 group-hover:border-amber-500/40 group-hover:scale-105 transition-all">
                      <Wallet className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Withdraw Balance</p>
                      <p className="text-[11px] text-zinc-500">Request payout via bKash/Nagad</p>
                    </div>
                  </button>

                  <button
                    onClick={() => setActiveTab("profile")}
                    className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-left hover:border-amber-500/40 hover:bg-zinc-900/70 transition-all group"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-amber-400 group-hover:border-amber-500/40 group-hover:scale-105 transition-all">
                      <Store className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Store Profile</p>
                      <p className="text-[11px] text-zinc-500">Edit branding, logo, banner</p>
                    </div>
                  </button>

                  <Link
                    href={`/seller/${vendor?.slug}`}
                    target="_blank"
                    className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-left hover:border-amber-500/40 hover:bg-zinc-900/70 transition-all group"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-amber-400 group-hover:border-amber-500/40 group-hover:scale-105 transition-all">
                      <ExternalLink className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">Public Store</p>
                      <p className="text-[11px] text-zinc-500">View what buyers see</p>
                    </div>
                  </Link>
                </div>
              </div>

          {/* Membership Plan */}
          {vendor && vendor.status === "active" && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                <div>
                  <h3 className="text-base font-bold text-white">Seller Membership & Benefits</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Your current plan is <span className="font-bold text-amber-400 uppercase">{vendor.membership_plan || "basic"}</span>.
                    {vendor.membership_plan === "custom" ? " You have customized seller permissions configured by admin." : " Upgrade your plan to increase limits and unlock premium seller features."}
                  </p>
                </div>
                <div className="text-xs text-zinc-500">
                  Payments verified manually before activation
                </div>
              </div>

              {/* Membership status summary */}
              <div
                className={`mb-5 rounded-xl border px-4 py-3 text-xs ${
                  membershipDisplayState === "membership_required"
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                    : membershipDisplayState === "active_paid"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-300"
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-bold uppercase tracking-wide">
                    {membershipDisplayState === "custom" && "Custom Plan — managed by admin"}
                    {membershipDisplayState === "active_paid" &&
                      `Active Paid — ${(vendor.membership_plan || "basic").toUpperCase()}`}
                    {membershipDisplayState === "free_basic_active" && "Permanent Free Basic"}
                    {membershipDisplayState === "membership_required" && "Membership Required"}
                  </span>
                  {membershipDisplayState === "active_paid" && (
                    <span className="text-zinc-400">
                      Activated {fmtDate(vendor.membership_activated_at ? new Date(vendor.membership_activated_at) : null)}
                      {" · "}Expires {fmtDate(membershipExpiryDate)}
                    </span>
                  )}
                  {membershipDisplayState === "free_basic_active" && (
                    <span className="text-zinc-400">Free Basic access — no expiry. Upgrade below for more products and features.</span>
                  )}
                  {membershipDisplayState === "membership_required" && (
                    <span>
                      Your membership has expired or Free Basic is unavailable. Choose a plan below to renew and keep selling.
                    </span>
                  )}
                </div>
              </div>

              {membershipError && (
                <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{membershipError}</span>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                {(["basic", "premium", "pro"] as const).map((planName) => {
                  const planConfig = membershipPlans.find((p) => p.plan === planName) || {
                    plan: planName,
                    priceBdt: planName === "pro" ? 2000 : planName === "premium" ? 1000 : 500,
                    enabled: true,
                    features: {
                      product_limit: planName === "pro" ? 100 : planName === "premium" ? 25 : 5,
                      product_priority: planName === "pro" ? 10 : planName === "premium" ? 5 : 0,
                      whatsapp_enabled: true,
                      profile_picture_enabled: true,
                      cover_photo_enabled: planName !== "basic",
                      showcase_enabled: planName === "pro",
                    },
                  };

                  const isCurrent = (vendor.membership_plan || "basic") === planName;
                  const feats = planConfig.features;

                  const tierRank: Record<string, number> = { basic: 1, premium: 2, pro: 3, custom: 0 };
                  const currentRank = tierRank[vendor.membership_plan || "basic"] || 1;
                  const thisRank = tierRank[planName] || 1;
                  const isEligibleUpgrade = thisRank > currentRank;

                  return (
                    <div
                      key={planName}
                      className={`relative flex flex-col justify-between rounded-2xl border p-5 transition-all ${
                        isCurrent
                          ? "border-amber-500/50 bg-amber-500/5 shadow-lg shadow-amber-500/5 ring-1 ring-amber-500/30"
                          : "border-zinc-800 bg-zinc-950/70 hover:border-zinc-700"
                      }`}
                    >
                      {/* Top Plan Header */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <h4 className="text-base font-bold text-white capitalize">{planName}</h4>
                          {isCurrent && (
                            <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-400 uppercase tracking-wide">
                              Current Plan
                            </span>
                          )}
                        </div>

                        {/* Price */}
                        <div className="flex items-baseline gap-1 my-3">
                          <span className="text-2xl font-black text-white">
                            ৳{planConfig.priceBdt?.toLocaleString("en-BD") || "0"}
                          </span>
                          <span className="text-xs text-zinc-400 font-medium">BDT</span>
                        </div>

                        {/* Features List */}
                        <div className="space-y-2.5 pt-3 border-t border-zinc-800/80 text-xs">
                          {/* Product Limit */}
                          <div className="flex items-center gap-2">
                            <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span className="text-zinc-200">
                              Up to <strong className="text-white">{feats.product_limit}</strong> products
                            </span>
                          </div>

                          {/* Priority */}
                          <div className="flex items-center gap-2">
                            <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span className="text-zinc-200">
                              Priority rank: <strong className="text-amber-400">{feats.product_priority}</strong>
                            </span>
                          </div>

                          {/* WhatsApp Orders */}
                          <div className="flex items-center gap-2">
                            {feats.whatsapp_enabled ? (
                              <>
                                <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                <span className="text-zinc-200">Direct WhatsApp Orders</span>
                              </>
                            ) : (
                              <>
                                <X className="h-4 w-4 text-zinc-500 shrink-0" />
                                <span className="text-zinc-500">
                                  WhatsApp Orders <span className="text-[10px] uppercase font-semibold text-zinc-500">(Not Included)</span>
                                </span>
                              </>
                            )}
                          </div>

                          {/* Profile Picture */}
                          <div className="flex items-center gap-2">
                            {feats.profile_picture_enabled ? (
                              <>
                                <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                <span className="text-zinc-200">Store Avatar Upload</span>
                              </>
                            ) : (
                              <>
                                <X className="h-4 w-4 text-zinc-500 shrink-0" />
                                <span className="text-zinc-500">
                                  Store Avatar <span className="text-[10px] uppercase font-semibold text-zinc-500">(Not Included)</span>
                                </span>
                              </>
                            )}
                          </div>

                          {/* Cover Photo */}
                          <div className="flex items-center gap-2">
                            {feats.cover_photo_enabled ? (
                              <>
                                <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                <span className="text-zinc-200">Store Banner / Cover Photo</span>
                              </>
                            ) : (
                              <>
                                <X className="h-4 w-4 text-zinc-500 shrink-0" />
                                <span className="text-zinc-500">
                                  Store Banner <span className="text-[10px] uppercase font-semibold text-zinc-500">(Not Included)</span>
                                </span>
                              </>
                            )}
                          </div>

                          {/* Homepage Showcase */}
                          <div className="flex items-center gap-2">
                            {feats.showcase_enabled ? (
                              <>
                                <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                <span className="text-zinc-200 font-semibold text-amber-300">Homepage Showcase</span>
                              </>
                            ) : (
                              <>
                                <X className="h-4 w-4 text-zinc-500 shrink-0" />
                                <span className="text-zinc-500">
                                  Homepage Showcase <span className="text-[10px] uppercase font-semibold text-zinc-500">(Not Included)</span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Upgrade / Active CTA */}
                      <div className="mt-5 pt-3 border-t border-zinc-800/60">
                        {isCurrent ? (
                          <div className="w-full text-center py-2 text-xs font-bold text-amber-400 bg-amber-500/10 rounded-xl border border-amber-500/20">
                            Active Current Plan
                          </div>
                        ) : isEligibleUpgrade ? (
                          <button
                            onClick={() => startMembershipCheckout(planName)}
                            disabled={membershipLoading !== null || !planConfig.enabled}
                            className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 transition-all cursor-pointer shadow-md shadow-amber-500/10"
                          >
                            {membershipLoading === planName ? (
                              <span className="flex items-center justify-center gap-2">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Redirecting to Gateway...
                              </span>
                            ) : !planConfig.enabled ? (
                              "Currently Unavailable"
                            ) : (
                              `Upgrade to ${planName.toUpperCase()}`
                            )}
                          </button>
                        ) : (
                          <div className="w-full text-center py-2 text-xs text-zinc-500">
                            Included in your higher plan
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-[11px] text-zinc-500 text-center sm:text-left">
                Checkout opens the secure UddoktaPay payment gateway. Membership tier activates automatically after admin approval.
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
            <h3 className="text-sm font-bold text-white mb-2">Seller Guidelines</h3>
            <ul className="text-xs text-zinc-400 space-y-2 list-disc list-inside">
              <li>Every uploaded product begins with status <span className="text-amber-400 font-semibold">Pending Review</span>.</li>
              <li>The BEEEJOY administrator tests and approves software packages before they appear publicly.</li>
              <li>Free products allow visitors direct 1-click ZIP downloads.</li>
              <li>Premium products require your WhatsApp number so buyers can contact you directly with bKash/Nagad payments.</li>
            </ul>
          </div>
        </div>
      )}

      {/* 2. MY PRODUCTS TAB */}
      {activeTab === "products" && (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-white">Your Products</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    isAtProductLimit
                      ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                      : "bg-zinc-800 text-zinc-300 border-zinc-700"
                  }`}
                >
                  {activeProductCount} / {productLimit} products used
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Manage your software listings, review statuses, and download packages.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (isAtProductLimit) {
                    setFeedback({
                      type: "error",
                      message: `Product upload limit reached (${activeProductCount}/${productLimit} products). Upgrade your plan to list more products.`,
                    });
                    setActiveTab("overview");
                    return;
                  }
                  resetProductForm();
                  setActiveTab("upload");
                }}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                  isAtProductLimit
                    ? "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border border-zinc-700"
                    : "bg-amber-500 text-zinc-950 hover:bg-amber-400 shadow-md shadow-amber-500/10 cursor-pointer"
                }`}
              >
                <Plus className="h-4 w-4" />
                <span>Upload Product</span>
              </button>
              <button
                onClick={loadSellerProducts}
                disabled={loadingProducts}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingProducts ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Product Limit Warning Banner */}
          {isAtProductLimit && (
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-white">
                    Product Upload Limit Reached ({activeProductCount}/{productLimit} products)
                  </h4>
                  <p className="mt-0.5 text-[11px] text-zinc-300">
                    Your current plan allows up to {productLimit} published/pending products. Upgrade your membership plan in the Overview tab to list more software products.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab("overview")}
                className="shrink-0 rounded-xl bg-amber-500 px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 cursor-pointer transition-all"
              >
                Upgrade Plan
              </button>
            </div>
          )}

          {loadingProducts ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-12 text-center">
              <Package className="h-12 w-12 text-zinc-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-white">No products yet</h3>
              <p className="mt-1 text-xs text-zinc-400">Upload your first tool or extension to submit it for review.</p>
              <button
                onClick={() => {
                  resetProductForm();
                  setActiveTab("upload");
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950"
              >
                <Plus className="h-4 w-4" />
                <span>Upload Product</span>
              </button>
            </div>
          ) : (
            <div className="grid gap-4">
              {products.map((p) => {
                const isPublished = p.status === "published";
                const isPending = p.status === "pending_review";
                return (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 hover:border-zinc-700 transition-all"
                  >
                    <div className="flex items-center gap-4">
                      {p.thumbnail_url ? (
                        <img
                          src={p.thumbnail_url}
                          alt={p.title}
                          className="h-14 w-14 rounded-xl object-cover bg-zinc-950 border border-zinc-800 shrink-0"
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center text-zinc-600 shrink-0">
                          <Package className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white">{p.title}</h4>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                              isPublished
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                                : isPending
                                ? "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                                : "bg-zinc-700/20 text-zinc-400 border border-zinc-700/40"
                            }`}
                          >
                            {isPublished ? "Live / Published" : isPending ? "Pending Review" : "Draft"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 mt-1">
                          <span className="font-mono text-zinc-500">/{p.slug}</span>
                          <span>&bull;</span>
                          <span className="capitalize font-semibold text-zinc-300">
                            {p.product_type === "free" ? "Free" : `Premium (${formatPrice(p.price_cents, p.currency || "BDT")})`}
                          </span>
                          {p.metadata?.whatsapp_number && (
                            <>
                              <span>&bull;</span>
                              <span className="flex items-center gap-1 text-emerald-400">
                                <MessageCircle className="h-3 w-3" />
                                <span>{p.metadata.whatsapp_number}</span>
                              </span>
                            </>
                          )}
                        </div>
                        {p.metadata?.admin_feedback && (
                          <div className="mt-2 rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 text-xs text-rose-300">
                            <span className="font-bold">Admin Feedback:</span> {p.metadata.admin_feedback}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {isPublished && (
                        <Link
                          href={`/products/${p.slug}`}
                          target="_blank"
                          className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Live</span>
                        </Link>
                      )}
                      <button
                        onClick={() => startEditProduct(p)}
                        className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white hover:border-amber-500/50"
                      >
                        <Edit2 className="h-3.5 w-3.5 text-amber-400" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. UPLOAD / EDIT PRODUCT TAB */}
      {activeTab === "upload" && (
        <form onSubmit={handleSaveProduct} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white">
                {editingProductId ? "Edit Product" : "Upload New Product"}
              </h2>
              <p className="text-xs text-zinc-400">
                Products undergo review before appearing live in the catalog.
              </p>
            </div>
            {editingProductId && (
              <button
                type="button"
                onClick={resetProductForm}
                className="text-xs text-zinc-400 hover:text-white border border-zinc-800 rounded-lg px-3 py-1.5 transition-colors"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {/* BASIC INFORMATION */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400/90 flex items-center gap-2">
              <span>Basic Information</span>
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Product Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={productTitle}
                  onChange={(e) => handleProductTitleChange(e.target.value)}
                  placeholder="e.g. Illustrator Vector Auto-Align"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Software Category <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={productCategoryId}
                  onChange={(e) => setProductCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    Select a category
                  </option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  URL Slug <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={productSlug}
                  onChange={(e) => setProductSlug(e.target.value)}
                  placeholder="vector-auto-align"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm font-mono text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Description <span className="text-zinc-500 text-[11px]">(Features & instructions)</span>
              </label>
              <textarea
                rows={3}
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                placeholder="Key features, host compatibility, and instructions..."
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* PRODUCT TYPE */}
          <div className="space-y-3 pt-2 border-t border-zinc-800/80">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400/90">
              Product Type
            </h3>
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <button
                type="button"
                onClick={() => setProductType("free")}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  productType === "free"
                    ? "border-amber-500 bg-amber-500/10 text-white shadow-sm shadow-amber-500/10"
                    : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700"
                }`}
              >
                <div className="font-bold text-xs text-white">Free Download</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">1-click direct download</div>
              </button>
              <button
                type="button"
                onClick={() => setProductType("premium")}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  productType === "premium"
                    ? "border-amber-500 bg-amber-500/10 text-white shadow-sm shadow-amber-500/10"
                    : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700"
                }`}
              >
                <div className="font-bold text-xs text-white">Premium Software</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">WhatsApp direct order</div>
              </button>
            </div>
          </div>

          {/* PRICING & CONTACT (Premium only) */}
          {productType === "premium" && (
            <div className="space-y-4 pt-2 border-t border-zinc-800/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400/90">
                Pricing & WhatsApp Contact
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Price & Currency */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Price & Currency <span className="text-rose-400">*</span>
                  </label>
                  <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-950 overflow-hidden focus-within:border-amber-500">
                    <select
                      value={productCurrency}
                      onChange={(e) => setProductCurrency(e.target.value as "BDT" | "USD")}
                      className="bg-zinc-900 text-white text-xs font-bold px-3 py-2.5 border-r border-zinc-800 focus:outline-none cursor-pointer"
                    >
                      <option value="BDT">BDT (৳)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                    <span className="text-zinc-500 font-bold px-3 text-sm">
                      {productCurrency === "USD" ? "$" : "৳"}
                    </span>
                    <input
                      type="number"
                      step={productCurrency === "USD" ? "0.01" : "1"}
                      min="0.01"
                      required
                      value={productPrice}
                      onChange={(e) => setProductPrice(e.target.value)}
                      placeholder={productCurrency === "USD" ? "9.99" : "999"}
                      className="w-full bg-transparent text-white px-2 py-2.5 text-sm focus:outline-none font-mono"
                    />
                  </div>
                </div>

                {/* WhatsApp */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    WhatsApp Number <span className="text-rose-400">*</span>
                  </label>
                  <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm focus-within:border-amber-500">
                    <MessageCircle className="h-4 w-4 text-emerald-400 mr-2 shrink-0" />
                    <input
                      type="text"
                      required
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="8801876603607"
                      className="w-full bg-transparent text-white placeholder-zinc-500 focus:outline-none font-mono text-xs"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    7–15 digits without symbols. Customers order directly through this number.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* MEDIA: Thumbnail, ZIP package & Demo Video */}
          <div className="space-y-4 pt-2 border-t border-zinc-800/80">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400/90">
              Product Media & Files
            </h3>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Thumbnail */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Thumbnail Image <span className="text-rose-400">*</span>
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-xs file:font-semibold file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
                />
                {(imagePreview || existingThumbnailUrl) && (
                  <div className="mt-2.5 flex items-center gap-3">
                    <img
                      src={imagePreview || existingThumbnailUrl || ""}
                      alt="Thumbnail preview"
                      className="h-16 w-16 rounded-xl object-cover border border-zinc-800"
                    />
                    <span className="text-[11px] text-zinc-400">
                      {imageFile ? "New file selected" : "Current thumbnail"}
                    </span>
                  </div>
                )}
              </div>

              {/* Software ZIP */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Software Package <span className="text-zinc-500 text-[11px]">(.zip)</span>
                </label>
                <input
                  type="file"
                  accept={productType === "free" ? ".zip" : ".zip,.zxp,.tar.gz,.rar"}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file && productType === "free") {
                      const maxMB = 500; // Must match UP4EVER_MAX_UPLOAD_MB default (500 MB)
                      const fileMB = file.size / (1024 * 1024);
                      if (fileMB > maxMB) {
                        setFeedback({ type: "error", message: `File size ${fileMB.toFixed(2)} MB exceeds the ${maxMB} MB limit for Free products.` });
                        return;
                      }
                    }
                    setZipFile(file);
                  }}
                  className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-xs file:font-semibold file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  {productType === "free"
                    ? "Required .zip file for Free software. Uploaded to the configured download host (Up4ever by default) for 1-click downloads. Max 500 MB."
                    : "Optional for Premium (deliverable via WhatsApp)."}
                </p>
                {zipFile && (
                  <div className="mt-2 space-y-1">
                    <p className="text-[11px] font-mono text-emerald-400">
                      Selected: {zipFile.name} ({(zipFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </p>
                    {zipUploadProgress !== null && (
                      <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all duration-300"
                          style={{ width: `${zipUploadProgress}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* External Download Link (any approved host, Up4ever included) */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  External Download Link <span className="text-zinc-500 text-[11px]">(Optional)</span>
                </label>
                <input
                  type="url"
                  value={externalDownloadUrl}
                  onChange={(e) => setExternalDownloadUrl(e.target.value)}
                  placeholder="https://drive.google.com/... or https://www.up-4ever.net/... (any approved host)"
                  className={`block w-full text-xs rounded-lg border bg-zinc-950 px-3 py-2 text-zinc-100 placeholder-zinc-500 focus:outline-none ${
                    externalUrlCheck && !externalUrlCheck.ok && externalUrlCheck.code !== "host_not_approved"
                      ? "border-rose-500/60 focus:border-rose-500"
                      : "border-zinc-700 focus:border-amber-500"
                  }`}
                />
                {externalUrlCheck && !externalUrlCheck.ok ? (
                  <p
                    className={`mt-1 text-[11px] leading-relaxed ${
                      externalUrlCheck.code === "host_not_approved" ? "text-amber-400" : "text-rose-400"
                    }`}
                  >
                    {externalUrlCheck.message}
                    {externalUrlCheck.code === "host_not_approved" && (
                      <>
                        {" "}
                        If this host is not one of the built-in providers it must be approved by an admin
                        (Admin → Download Operations → Approved download hosts) before the link is accepted.
                      </>
                    )}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Accepts any HTTPS link from a supported provider (Google Drive, Dropbox, Pixeldrain, MEGA,
                    Gofile, OneDrive, MediaFire, Up4ever) or any host an admin has approved. If provided, this
                    link is used for downloads instead of the uploaded package.
                  </p>
                )}
              </div>
            </div>

            {/* DEMO VIDEO (Optional) */}
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Video className="h-4 w-4 text-amber-400" />
                  <span>Demo Video (Optional)</span>
                </label>

                {/* Mode Selector */}
                <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoMode("none");
                      setRemoveExistingVideo(true);
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                      videoMode === "none" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    None
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoMode("youtube");
                      setRemoveExistingVideo(false);
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                      videoMode === "youtube" ? "bg-amber-500 text-zinc-950 font-bold" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    YouTube
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoMode("upload");
                      setRemoveExistingVideo(false);
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                      videoMode === "upload" ? "bg-amber-500 text-zinc-950 font-bold" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Upload Video
                  </button>
                </div>
              </div>

              {/* YouTube input */}
              {videoMode === "youtube" && (
                <div>
                  <input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                  />
                  {youtubeUrl && getYouTubeEmbedUrl(youtubeUrl) && (
                    <div className="mt-2.5 aspect-video max-w-sm rounded-xl overflow-hidden border border-zinc-800">
                      <iframe
                        src={getYouTubeEmbedUrl(youtubeUrl) || ""}
                        title="Demo Preview"
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Video upload input */}
              {videoMode === "upload" && (
                <div className="space-y-2">
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f && f.size > 200 * 1024 * 1024) {
                        alert("Video file size cannot exceed 200MB");
                        return;
                      }
                      setVideoFile(f);
                    }}
                    className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-xs file:font-semibold file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>Supports .mp4, .webm, .mov (Max 200MB)</span>
                    <span className="text-amber-400/80">Saved securely in private storage until Admin approval</span>
                  </div>

                  {videoFile && (
                    <div className="rounded-lg bg-zinc-900 border border-zinc-800 p-2 text-xs text-zinc-300 flex items-center justify-between">
                      <span className="font-mono truncate">{videoFile.name} ({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)</span>
                      <span className="text-emerald-400 font-semibold shrink-0 ml-2">Ready to upload</span>
                    </div>
                  )}

                  {videoUploadProgress !== null && videoUploadProgress > 0 && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all duration-300"
                          style={{ width: `${videoUploadProgress}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-zinc-400">Uploading video to secure staging...</span>
                    </div>
                  )}

                  {/* Existing pending or published video preview */}
                  {!videoFile && (signedPreviewUrl || existingPublishedVideoUrl) && (
                    <div className="pt-2">
                      <span className="text-[11px] font-semibold text-zinc-400 block mb-1">
                        Current Video Preview ({existingPendingVideoPath ? "Pending Admin Approval" : "Published"}):
                      </span>
                      <div className="max-w-sm rounded-xl overflow-hidden border border-zinc-800 bg-black">
                        <video
                          src={signedPreviewUrl || existingPublishedVideoUrl || ""}
                          controls
                          className="w-full max-h-48 object-contain"
                        />
                      </div>
                    </div>
                  )}
                  {loadingPreviewUrl && (
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <Loader2 className="h-3 w-3 animate-spin text-amber-400" />
                      <span>Loading secure preview...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* SUBMIT BUTTON */}
          <div className="border-t border-zinc-800/80 pt-4 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={actionLoading === "save_product"}
              className="rounded-xl bg-amber-500 px-6 py-3 text-xs font-bold text-zinc-950 hover:bg-amber-400 shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-2 transition-all"
            >
              {actionLoading === "save_product" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{editingProductId ? "Resubmit for Review" : "Submit for Review"}</span>
            </button>
          </div>
        </form>
      )}

      {/* 4. MY PROFILE TAB */}
      {activeTab === "profile" && (
        <form onSubmit={handleUpdateProfile} className="space-y-6">
          {/* Header */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
            <div className="border-b border-zinc-800/80 pb-4 mb-6">
              <h2 className="text-lg font-bold text-white">My Profile</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Public store:{" "}
                <Link href={`/seller/${vendor?.slug}`} target="_blank" className="text-amber-400 hover:underline font-mono">
                  /seller/{vendor?.slug}
                </Link>
              </p>
            </div>

            {/* Cover Photo */}
            <div className="mb-6">
              <span className="block text-xs font-bold uppercase text-zinc-400 mb-2">Cover Photo</span>
              {/* Cover preview / placeholder */}
              <div className="relative w-full mb-12">
                <div className="relative w-full aspect-[4/1] rounded-2xl overflow-hidden border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950">
                  {!removeCover && (coverPreview || profileCoverUrl) ? (
                    <img
                      src={coverPreview || profileCoverUrl}
                      alt="Cover"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <ImageIcon className="h-10 w-10 text-zinc-700" />
                    </div>
                  )}
                </div>
                {/* Avatar overlapping cover centered without being clipped */}
                <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 z-10">
                  <div className="h-20 w-20 rounded-full border-4 border-zinc-900 bg-zinc-800 overflow-hidden shadow-xl">
                    {!removeAvatar && (avatarPreview || profileAvatarUrl) ? (
                      <img
                        src={avatarPreview || profileAvatarUrl}
                        alt="Avatar"
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-400 to-amber-600 text-2xl font-black text-zinc-950">
                        {profileStoreName?.charAt(0)?.toUpperCase() || "S"}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Cover actions */}
              <div className="flex items-center gap-3 mt-2">
                {(vendor as any)?.cover_photo_enabled !== false ? (
                  <label className="cursor-pointer rounded-lg bg-zinc-800 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-700 transition-colors">
                    {profileCoverUrl || coverPreview ? "Change Cover" : "Upload Cover"}
                    <input type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />
                  </label>
                ) : (
                  <span className="text-xs text-rose-400">Cover photo uploads disabled by admin</span>
                )}
                {(!removeCover && (profileCoverUrl || coverPreview)) && (
                  <button
                    type="button"
                    onClick={() => { setRemoveCover(true); setCoverFile(null); setCoverPreview(null); }}
                    className="text-xs text-rose-400 hover:text-rose-300 transition-colors"
                  >
                    Remove Cover
                  </button>
                )}
                <span className="text-xs text-zinc-500">Max 5 MB · PNG, JPG, WebP</span>
              </div>
            </div>

            {/* Avatar section (below cover preview) */}
            <div className="pt-2 mb-6">
              <span className="block text-xs font-bold uppercase text-zinc-400 mb-2">Profile Picture</span>
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full border-2 border-zinc-700 bg-zinc-800 overflow-hidden shrink-0">
                  {!removeAvatar && (avatarPreview || profileAvatarUrl) ? (
                    <img src={avatarPreview || profileAvatarUrl} alt="Avatar" className="h-full w-full object-cover object-center" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-400 to-amber-600 text-xl font-black text-zinc-950">
                      {profileStoreName?.charAt(0)?.toUpperCase() || "S"}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  {(vendor as any)?.profile_picture_enabled !== false ? (
                    <label className="cursor-pointer rounded-lg bg-zinc-800 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-700 transition-colors inline-block">
                      {profileAvatarUrl || avatarPreview ? "Change Photo" : "Upload Photo"}
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                    </label>
                  ) : (
                    <span className="text-xs text-rose-400">Profile picture uploads disabled by admin</span>
                  )}
                  {(!removeAvatar && (profileAvatarUrl || avatarPreview)) && (
                    <button
                      type="button"
                      onClick={() => { setRemoveAvatar(true); setAvatarFile(null); setAvatarPreview(null); }}
                      className="text-xs text-rose-400 hover:text-rose-300 transition-colors text-left"
                    >
                      Remove Photo
                    </button>
                  )}
                  <span className="text-xs text-zinc-500">Max 3 MB · PNG, JPG, WebP</span>
                </div>
              </div>
            </div>

            {/* Text fields */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase text-zinc-400 mb-1.5">
                  Store Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required={Boolean(vendor)}
                  value={profileStoreName}
                  onChange={(e) => setProfileStoreName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-zinc-400 mb-1.5">
                  Store Username <span className="text-rose-400">*</span>
                </label>
                <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm">
                  <span className="select-none text-zinc-500">/seller/</span>
                  <input
                    type="text"
                    required={Boolean(vendor)}
                    value={profileSlug}
                    onChange={(e) => setProfileSlug(e.target.value)}
                    className="w-full bg-transparent text-white font-mono focus:outline-none ml-1"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5">
              <label className="block text-xs font-bold uppercase text-zinc-400 mb-1.5">
                Short Bio <span className="text-zinc-500 font-normal">(Optional)</span>
              </label>
              <textarea
                rows={3}
                value={profileBio}
                onChange={(e) => setProfileBio(e.target.value)}
                placeholder="Tell customers about the software, CEP plugins, or tools you build…"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none resize-none"
              />
            </div>

            {/* Upload progress */}
            {uploadProgress && (
              <div className="flex items-center gap-2 mt-3 text-xs text-amber-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{uploadProgress}</span>
              </div>
            )}

            {/* Save */}
            <div className="border-t border-zinc-800/80 mt-6 pt-4 flex justify-end">
              <button
                type="submit"
                disabled={actionLoading === "update_profile"}
                className="rounded-xl bg-amber-500 px-6 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-2 transition-all"
              >
                {actionLoading === "update_profile" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>Save Profile</span>
              </button>
            </div>
          </div>
        </form>
      )}
      {/* TAB: WITHDRAW */}
      {activeTab === "withdraw" && (
        <div className="space-y-6">
          <div className="border-b border-zinc-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-white">Withdraw Earnings</h2>
              <p className="text-xs text-zinc-500 mt-1">Request a payout of your available completed BDT sales earnings.</p>
            </div>
            <button
              onClick={() => loadWithdrawals()}
              disabled={loadingWithdrawals}
              className="self-start sm:self-auto flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingWithdrawals ? "animate-spin text-amber-400" : ""}`} />
              <span>Refresh Balance</span>
            </button>
          </div>

          {/* Feedback banner */}
          {withdrawFeedback && (
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 text-xs font-medium ${
                withdrawFeedback.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {withdrawFeedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              )}
              <div className="flex-1">{withdrawFeedback.message}</div>
              <button
                type="button"
                onClick={() => setWithdrawFeedback(null)}
                className="text-zinc-500 hover:text-white"
              >
                &times;
              </button>
            </div>
          )}

          {/* Balance Breakdown Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-1">Available for Payout</p>
              <p className="text-2xl font-extrabold tracking-tight text-white">
                {financialSummary.availableBdt} <span className="text-xs font-semibold text-amber-400/80">BDT</span>
              </p>
              <p className="text-xs text-zinc-400 mt-2">Ready to withdraw</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Total Earned (Gross)</p>
              <p className="text-2xl font-bold tracking-tight text-white">
                {financialSummary.totalEarnedBdt} <span className="text-xs font-semibold text-zinc-400">BDT</span>
              </p>
              <p className="text-xs text-zinc-500 mt-2">Completed BDT sales</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Pending Amount</p>
              <p className="text-2xl font-bold tracking-tight text-amber-300">
                {financialSummary.pendingBdt} <span className="text-xs font-semibold text-zinc-400">BDT</span>
              </p>
              <p className="text-xs text-zinc-500 mt-2">Awaiting admin review</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Approved Amount</p>
              <p className="text-2xl font-bold tracking-tight text-blue-400">
                {financialSummary.approvedBdt} <span className="text-xs font-semibold text-zinc-400">BDT</span>
              </p>
              <p className="text-xs text-zinc-500 mt-2">Approved, awaiting payout</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Total Paid Out</p>
              <p className="text-2xl font-bold tracking-tight text-emerald-400">
                {financialSummary.paidOutBdt} <span className="text-xs font-semibold text-zinc-400">BDT</span>
              </p>
              <p className="text-xs text-zinc-500 mt-2">Successfully disbursed</p>
            </div>
          </div>

          {/* Active Withdrawal Form */}
          <form onSubmit={handleWithdrawSubmit} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-sm font-bold text-white">Submit Withdrawal Request</h3>
              <span className="text-[11px] text-zinc-400">
                Available: <span className="font-bold text-amber-400">{financialSummary.availableBdt} BDT</span>
              </span>
            </div>

            {/* Amount */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-zinc-400">
                  Amount to Withdraw (BDT) <span className="text-amber-500">*</span>
                </label>
                {Number(financialSummary.availableBdt) > 0 && (
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(financialSummary.availableBdt)}
                    className="text-[11px] font-bold text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    Max: ৳{financialSummary.availableBdt}
                  </button>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Number(financialSummary.availableBdt) || undefined}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="e.g. 500.00"
                required
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-amber-500 focus:outline-none"
              />
              <p className="text-[11px] text-zinc-500 mt-1">Enter any amount up to your available balance (max 2 decimal places).</p>
            </div>

            {/* Payment Method */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                Payment Channel <span className="text-amber-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(["bkash", "nagad", "bank"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setWithdrawMethod(m)}
                    className={`rounded-xl border py-2.5 text-xs font-bold transition-all ${
                      withdrawMethod === m
                        ? "border-amber-500/60 bg-amber-500/10 text-amber-400 shadow-sm shadow-amber-500/10"
                        : "border-zinc-700 bg-zinc-950 text-zinc-400 hover:border-zinc-600"
                    }`}
                  >
                    {m === "bkash" ? "bKash" : m === "nagad" ? "Nagad" : "Bank Transfer"}
                  </button>
                ))}
              </div>
            </div>

            {/* Account Number */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                {withdrawMethod === "bank" ? "Bank Account Number" : "Mobile Wallet Number"}{" "}
                <span className="text-amber-500">*</span>
              </label>
              <input
                type="text"
                value={withdrawAccount}
                onChange={(e) => setWithdrawAccount(e.target.value)}
                placeholder={withdrawMethod === "bank" ? "e.g. 151.110.123456" : "e.g. 017XXXXXXXX"}
                required
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {/* Additional Details */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-400">
                {withdrawMethod === "bank" ? "Bank Name, Branch & Routing Number" : "Additional Account Notes (Optional)"}
              </label>
              <input
                type="text"
                value={withdrawAccountDetails}
                onChange={(e) => setWithdrawAccountDetails(e.target.value)}
                placeholder={
                  withdrawMethod === "bank"
                    ? "e.g. Dutch-Bangla Bank, Mohakhali Branch, Routing: 09027..."
                    : "e.g. Personal account"
                }
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={submittingWithdraw || Number(financialSummary.availableBdt) <= 0}
              className="w-full rounded-xl bg-amber-500 px-6 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 shadow-md shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all"
            >
              {submittingWithdraw ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting Payout Request...</span>
                </>
              ) : (
                <>
                  <Wallet className="h-4 w-4" />
                  <span>Submit Withdrawal Request</span>
                </>
              )}
            </button>
            {Number(financialSummary.availableBdt) <= 0 && (
              <p className="text-center text-xs text-zinc-500">
                You do not currently have any available balance to withdraw. Completed sales will credit your balance automatically.
              </p>
            )}
          </form>
        </div>
      )}

      {/* TAB: WITHDRAWAL HISTORY */}
      {activeTab === "withdrawal-history" && (
        <div className="space-y-6">
          <div className="border-b border-zinc-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-white">Withdrawal History</h2>
              <p className="text-xs text-zinc-500 mt-1">Track the processing status of all your past withdrawal requests.</p>
            </div>
            <button
              onClick={() => loadWithdrawals()}
              disabled={loadingWithdrawals}
              className="self-start sm:self-auto flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingWithdrawals ? "animate-spin text-amber-400" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          {/* Table Container */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
            {withdrawals.length > 0 ? (
              <div className="divide-y divide-zinc-800">
                <div className="hidden sm:grid grid-cols-6 gap-4 px-5 py-3 border-b border-zinc-800 bg-zinc-900 font-bold uppercase tracking-wider text-[11px] text-zinc-500">
                  <span>Date</span>
                  <span>Amount (BDT)</span>
                  <span>Method</span>
                  <span>Account</span>
                  <span>Status</span>
                  <span>Reference / Note</span>
                </div>

                {withdrawals.map((w: any) => (
                  <div
                    key={w.id}
                    className="flex flex-col sm:grid sm:grid-cols-6 gap-2 sm:gap-4 px-5 py-4 text-xs transition-colors hover:bg-zinc-800/20"
                  >
                    <div className="text-zinc-400">
                      <span className="sm:hidden font-semibold text-zinc-500 mr-2">Date:</span>
                      {new Date(w.created_at).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </div>

                    <div className="font-extrabold text-white text-sm">
                      <span className="sm:hidden font-semibold text-zinc-500 text-xs mr-2">Amount:</span>
                      {Number(w.amount_bdt).toFixed(2)} BDT
                    </div>

                    <div className="capitalize text-zinc-300">
                      <span className="sm:hidden font-semibold text-zinc-500 mr-2">Method:</span>
                      {w.payment_method === "bkash" ? "bKash" : w.payment_method === "nagad" ? "Nagad" : "Bank"}
                    </div>

                    <div className="font-mono text-zinc-300 truncate" title={w.account_number}>
                      <span className="sm:hidden font-semibold text-zinc-500 mr-2">Account:</span>
                      {w.account_number}
                    </div>

                    <div>
                      <span className="sm:hidden font-semibold text-zinc-500 mr-2">Status:</span>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold capitalize ${
                          w.status === "paid"
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                            : w.status === "approved"
                            ? "bg-blue-500/10 text-blue-400 border border-blue-500/30"
                            : w.status === "rejected"
                            ? "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                            : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                        }`}
                      >
                        {w.status}
                      </span>
                    </div>

                    <div className="text-zinc-400 truncate">
                      <span className="sm:hidden font-semibold text-zinc-500 mr-2">Ref / Reason:</span>
                      {w.status === "paid" && (
                        <span className="font-mono text-emerald-300 font-semibold" title={w.transaction_reference}>
                          Ref: {w.transaction_reference || "—"}
                        </span>
                      )}
                      {w.status === "rejected" && (
                        <span className="text-rose-400" title={w.rejection_reason}>
                          Reason: {w.rejection_reason || "Rejected"}
                        </span>
                      )}
                      {w.status !== "paid" && w.status !== "rejected" && (
                        <span className="text-zinc-600">—</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Empty State */
              <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900">
                  <History className="h-7 w-7 text-zinc-600" />
                </div>
                <p className="text-sm font-semibold text-zinc-300">No withdrawal requests yet</p>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Your withdrawal requests will appear here once you submit your first request.
                </p>
                <button
                  onClick={() => setActiveTab("withdraw")}
                  className="mt-5 flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2 text-xs font-semibold text-amber-400 hover:bg-amber-500/15 transition-all"
                >
                  <Wallet className="h-4 w-4" />
                  Go to Withdraw
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: TRANSACTIONS */}
      {activeTab === "transactions" && (
        <div className="space-y-6">
          <div className="border-b border-zinc-800 pb-3">
            <h2 className="text-lg font-bold text-white">Transactions</h2>
            <p className="text-xs text-zinc-500 mt-1">A full record of financial transactions associated with your store.</p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
            <div className="hidden sm:grid grid-cols-5 gap-4 px-5 py-3 border-b border-zinc-800 bg-zinc-900">
              {["Date", "Transaction ID", "Product", "Amount (BDT)", "Status"].map((h) => (
                <span key={h} className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  {h}
                </span>
              ))}
            </div>

            {/* Empty State */}
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900">
                <ArrowRightLeft className="h-7 w-7 text-zinc-600" />
              </div>
              <p className="text-sm font-semibold text-zinc-300">No transactions yet</p>
              <p className="mt-1.5 text-xs text-zinc-500">
                Completed sales and withdrawals will appear here once your store receives orders.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB: EARNING LOG */}
      {activeTab === "earning-log" && (
        <div className="space-y-6">
          <div className="border-b border-zinc-800 pb-3">
            <h2 className="text-lg font-bold text-white">Earning Log</h2>
            <p className="text-xs text-zinc-500 mt-1">Detailed breakdown of earnings from every completed sale.</p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
            <div className="hidden sm:grid grid-cols-5 gap-4 px-5 py-3 border-b border-zinc-800 bg-zinc-900">
              {["Date", "Product", "Order ID", "Sale Amount", "Your Earning"].map((h) => (
                <span key={h} className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  {h}
                </span>
              ))}
            </div>

            {/* Empty State */}
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900">
                <BookOpen className="h-7 w-7 text-zinc-600" />
              </div>
              <p className="text-sm font-semibold text-zinc-300">No earnings recorded yet</p>
              <p className="mt-1.5 text-xs text-zinc-500">
                Each completed order will generate an entry here with your payout breakdown.
              </p>
            </div>
          </div>
        </div>
      )}

        </main>
      </div>
    </div>
  );
}
