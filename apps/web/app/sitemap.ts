import type { MetadataRoute } from "next";
import { getAdminClient } from "@/lib/insforge-server";

const SITE_URL = "https://www.beesoft.site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  try {
    const db = getAdminClient();
    const { data, error } = await db
      .from("products")
      .select("slug, updated_at, created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(5000);

    if (error) {
      console.error("Sitemap product query failed:", error.message);
      return staticRoutes;
    }

    const productRoutes: MetadataRoute.Sitemap = (data ?? [])
      .filter((product) => typeof product.slug === "string" && product.slug.length > 0)
      .map((product) => {
        const dateValue = product.updated_at || product.created_at;
        const lastModified = dateValue ? new Date(dateValue) : undefined;

        return {
          url: `${SITE_URL}/products/${encodeURIComponent(product.slug)}`,
          ...(lastModified && !Number.isNaN(lastModified.getTime())
            ? { lastModified }
            : {}),
          changeFrequency: "weekly" as const,
          priority: 0.8,
        };
      });

    return [...staticRoutes, ...productRoutes];
  } catch (error) {
    console.error("Sitemap generation failed:", error);
    return staticRoutes;
  }
}
