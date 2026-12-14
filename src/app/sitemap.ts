import { GUIDES } from "@/content/guides";
import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, SITE } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map(page => {
    const guide = GUIDES.find(g => page.path === `/guias/${g.slug}`);
    return {
      url: `${SITE.url}${page.path}`,
      changeFrequency: page.priority >= 0.8 ? "weekly" : "monthly",
      priority: page.priority,
      ...(guide ? { lastModified: `${guide.updated ?? guide.date}T00:00:00Z` } : {}),
    };
  });
}
