import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const routes: Array<{
  path: string;
  lastModified: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
}> = [
  { path: "", lastModified: "2026-12-10", changeFrequency: "weekly", priority: 1.0 },
  { path: "/dawingo", lastModified: "2026-12-10", changeFrequency: "weekly", priority: 0.9 },
  { path: "/contact", lastModified: "2026-12-10", changeFrequency: "monthly", priority: 0.8 },
  { path: "/policies/privacy", lastModified: "2026-07-06", changeFrequency: "yearly", priority: 0.3 },
  { path: "/policies/terms", lastModified: "2026-07-06", changeFrequency: "yearly", priority: 0.3 },
  { path: "/policies/payments-refunds", lastModified: "2026-07-06", changeFrequency: "yearly", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map(({ path, lastModified, changeFrequency, priority }) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
