import type { MetadataRoute } from "next";
import prisma from "@/lib/prisma";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://www.dappersfit.com";
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/catalog`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/request-watch`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/shipping-policy`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/refund-policy`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  try {
    const categories = await prisma.category.findMany({ select: { name: true } });
    const brandRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
      url: `${baseUrl}/?brand=${encodeURIComponent(c.name)}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.85,
    }));
    return [...staticRoutes, ...brandRoutes];
  } catch {
    return staticRoutes;
  }
}
