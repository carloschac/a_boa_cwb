import type { MetadataRoute } from "next";
const baseUrl = process.env.AUTH_URL ?? "http://localhost:3000";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/eventos", "/estabelecimentos"],
      disallow: ["/admin", "/api", "/sair", "/explorar"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
