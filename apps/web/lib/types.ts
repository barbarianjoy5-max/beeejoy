// ==============================================================================
// BEEEJOY Domain Types & Data Contracts
// ==============================================================================

export type UserRole = "customer" | "vendor" | "admin";
export type VendorStatus = "pending" | "active" | "suspended";

export interface Vendor {
  id: string;
  user_id: string;
  store_name: string;
  slug: string;
  bio: string | null;
  cover_url: string | null;
  avatar_url?: string | null;
  status: VendorStatus;
  commission_rate: number;
  payout_info?: Record<string, any>;
  membership_plan?: "basic" | "premium" | "pro" | "custom" | null;
  membership_activated_at?: string | null;
  membership_expires_at?: string | null;
  free_basic_status?: "inherit" | "granted" | "revoked" | string | null;
  product_limit?: number | null;
  product_priority?: number | null;
  whatsapp_enabled?: boolean | null;
  profile_picture_enabled?: boolean | null;
  cover_photo_enabled?: boolean | null;
  showcase_enabled?: boolean | null;
  downloadable_enabled?: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface PublicVendor {
  id: string;
  store_name: string;
  slug: string;
  bio: string | null;
  cover_url: string | null;
  avatar_url?: string | null;
  created_at: string;
  product_priority?: number | null;
  whatsapp_enabled?: boolean | null;
  showcase_enabled?: boolean | null;
}

export interface HomepageAnimationConfig {
  enabled: boolean;
  video_url: string | null;
  storage_path?: string | null;
  updated_at?: string;
}

/** Normalized visor region as fractions (0-1) of the mascot video frame. */
export interface VisorRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius as fraction of the smaller side (0-0.5). */
  radius?: number;
}

export interface VisorVideoConfig {
  enabled: boolean;
  video_url: string | null;
  storage_path?: string | null;
  region?: VisorRegion;
  updated_at?: string;
}

export type HeroMediaType = "gif" | "video";

export type HeroMediaPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "custom";

export interface HeroMediaConfig {
  enabled: boolean;
  type: HeroMediaType;
  media_url: string | null;
  storage_path: string | null;
  position: HeroMediaPosition;
  /** Custom offset as % of hero section (only used when position === "custom"). */
  offset_x: number;
  offset_y: number;
  /** Desktop size in px (0 = auto). */
  desktop_width: number;
  desktop_height: number;
  /** Mobile size in px (0 = auto). */
  mobile_width: number;
  mobile_height: number;
  show_on_desktop: boolean;
  show_on_mobile: boolean;
  updated_at?: string;
}

export interface HeroContentConfig {
  heading: string;
  description: string;
  phrases: string[];
  typewriter_enabled: boolean;
  cursor_enabled: boolean;
  typing_speed_ms: number;
  deleting_speed_ms: number;
  pause_ms: number;
  updated_at?: string | null;
}

export interface SiteBrandingConfig {
  icon_url: string | null;
  icon_storage_path?: string | null;
  wordmark_url: string | null;
  wordmark_storage_path?: string | null;
  /**
   * Light-theme variants. The fields above are the Dark-mode assets (and the
   * defaults for existing installs); these are optional overrides used only
   * while the global light theme is active. When unset, the dark asset is
   * shown in both themes.
   */
  icon_light_url?: string | null;
  icon_light_storage_path?: string | null;
  wordmark_light_url?: string | null;
  wordmark_light_storage_path?: string | null;
  /**
   * Global display sizes (px). They only affect how the stored assets render,
   * never the uploaded files themselves. Optional so older rows, which were
   * written before these controls existed, keep working.
   */
  icon_size_px?: number;
  wordmark_size_px?: number;
  seller_avatar_size_px?: number;
  /**
   * Color & typography customization. All optional — existing installs
   * keep working with the shipped defaults when these are absent.
   */
  colors?: SiteThemeColors | null;
  fonts?: SiteThemeFonts | null;
  updated_at?: string;
}

/** Admin-customizable color palette. All values are valid CSS hex (#rrggbb). */
export interface SiteThemeColors {
  primary?: string | null;
  secondary?: string | null;
  accent?: string | null;
  page_bg?: string | null;
  surface_bg?: string | null;
  text_primary?: string | null;
  text_muted?: string | null;
  button_bg?: string | null;
  button_text?: string | null;
  border?: string | null;
}

/** Admin-customizable font families. Values are font-family strings. */
export interface SiteThemeFonts {
  heading?: string | null;
  body?: string | null;
  button?: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export type ProductType = "free" | "premium" | "cep_extension" | "script" | "standalone" | "plugin";
export type ProductStatus = "draft" | "pending_review" | "published" | "archived";

export interface Product {
  id: string;
  vendor_id?: string | null;
  vendor?: PublicVendor | null;
  category_id?: string | null;
  title: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  product_type: ProductType;
  price_cents: number;
  currency: string;
  status: ProductStatus;
  thumbnail_url: string | null;
  screenshots: string[];
  metadata?: {
    youtube_url?: string;
    whatsapp_number?: string;
    demo_video_path?: string;
    pending_video_path?: string;
    min_illustrator_version?: string;
    max_illustrator_version?: string;
    cep_version?: string;
    os_compatibility?: string[];
    features?: string[];
    [key: string]: any;
  };
  is_featured: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Format a price from cents with correct currency symbol.
 * currency = "BDT" → ৳1,000 BDT
 * currency = "USD" → $10.00 USD
 */
export function formatPrice(priceCents: number, currency: string): string {
  const amount = priceCents / 100;
  if (currency === "USD") {
    return `$${amount.toFixed(2)}`;
  }
  // Default BDT
  return `৳${amount.toLocaleString("en-BD")}`;
}

/**
 * Format a WhatsApp order message with correct currency.
 */
export function formatOrderMessage(title: string, priceCents: number, currency: string): string {
  const priceStr = formatPrice(priceCents, currency);
  const currencyLabel = currency === "USD" ? "USD" : "BDT";
  return `Hello, I would like to order "${title}" (Price: ${priceStr} ${currencyLabel}) from BEEEJOY.`;
}

export interface SoftwareRelease {
  id: string;
  product_id: string;
  version_str: string;
  changelog: string | null;
  storage_path: string;
  file_checksum_sha256: string | null;
  file_size_bytes: number | null;
  min_host_version: string | null;
  max_host_version: string | null;
  is_active: boolean;
  created_at: string;
}

export type OrderStatus =
  | "pending_payment"
  | "under_review"
  | "completed"
  | "cancelled"
  | "refunded";

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  total_amount_cents: number;
  currency: string;
  payment_method: string;
  status: OrderStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ManualPaymentSubmission {
  id: string;
  order_id: string;
  payment_channel: "bkash" | "nagad" | "bank";
  sender_identifier: string;
  transaction_ref: string;
  receipt_storage_path: string | null;
  status: "submitted" | "verified" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  admin_notes: string | null;
  created_at: string;
}

export interface SoftwareLicense {
  id: string;
  order_id: string;
  customer_id: string;
  product_id: string;
  key_prefix: string;
  status: "active" | "suspended" | "revoked" | "expired";
  max_activations: number;
  current_activations: number;
  grace_period_days: number;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  product?: Product;
}

export type WithdrawalStatus = "pending" | "approved" | "paid" | "rejected";
export type WithdrawalPaymentMethod = "bkash" | "nagad" | "bank";

export interface SellerWithdrawal {
  id: string;
  vendor_id: string;
  amount_bdt: number | string;
  payment_method: WithdrawalPaymentMethod;
  account_number: string;
  account_details: Record<string, any>;
  status: WithdrawalStatus;
  rejection_reason: string | null;
  processed_at: string | null;
  processed_by: string | null;
  transaction_reference: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  vendor?: {
    id: string;
    store_name: string;
    slug: string;
  } | null;
}

export interface SellerFinancialSummary {
  totalEarnedBdt: string;
  paidOutBdt: string;
  reservedBdt: string;
  pendingBdt: string;
  approvedBdt: string;
  availableBdt: string;
  pendingCount: number;
}

export type DownloadProvider = 
  | "insforge_storage"
  | "vercel_blob"
  | "google_drive"
  | "mega"
  | "pixeldrain"
  | "gofile"
  | "up4ever"
  | "custom_url";

export type DownloadSourceStatus = "active" | "inactive" | "error";

// Runtime values for validation
export const DOWNLOAD_PROVIDERS: DownloadProvider[] = [
  "insforge_storage",
  "vercel_blob",
  "google_drive",
  "mega",
  "pixeldrain",
  "gofile",
  "up4ever",
  "custom_url",
];

export const DOWNLOAD_SOURCE_STATUSES: DownloadSourceStatus[] = [
  "active",
  "inactive",
  "error",
];

export interface ProductDownloadSource {
  id: string;
  product_id: string;
  provider: DownloadProvider;
  display_name: string;
  priority: number;
  is_primary: boolean;
  status: DownloadSourceStatus;
  config: Record<string, any>;
  direct_download_url: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  checksum_sha256: string | null;
  last_verified_at: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDownloadSourceInput {
  product_id: string;
  provider: DownloadProvider;
  display_name: string;
  priority?: number;
  is_primary?: boolean;
  config: Record<string, any>;
  direct_download_url?: string | null;
  file_name?: string | null;
  file_size_bytes?: number | null;
  checksum_sha256?: string | null;
}

export interface UpdateDownloadSourceInput {
  display_name?: string;
  priority?: number;
  is_primary?: boolean;
  status?: DownloadSourceStatus;
  config?: Record<string, any>;
  direct_download_url?: string | null;
  file_name?: string | null;
  file_size_bytes?: number | null;
  checksum_sha256?: string | null;
}

export interface StorageEgressLog {
  id: string;
  bucket_name: string;
  object_path: string;
  bytes_transferred: number;
  product_id: string | null;
  download_source_id: string | null;
  downloaded_by: string | null;
  downloaded_at: string;
  user_agent: string | null;
  referrer: string | null;
}

export interface StorageQuotaAlert {
  id: string;
  bucket_name: string;
  quota_bytes: number;
  used_bytes: number;
  threshold_percent: number;
  alert_triggered: boolean;
  alert_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FreeDownloadControl {
  id: string;
  is_paused: boolean;
  paused_by: string | null;
  paused_at: string | null;
  pause_reason: string | null;
  created_at: string;
  updated_at: string;
}

