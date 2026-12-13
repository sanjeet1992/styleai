import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const isProd = process.env.APP_ENV === "production";
  return {
    rules: isProd
      ? [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/account", "/wishlist", "/go/", "/login", "/register"] }]
      : [{ userAgent: "*", disallow: "/" }], // keep staging/preview out of search engines
    sitemap: `${SITE.url.replace(/\/$/, "")}/sitemap.xml`,
  };
}
