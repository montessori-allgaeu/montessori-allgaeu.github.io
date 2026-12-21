import { defineConfig, sharpImageService } from "astro/config";
import { fileURLToPath } from "node:url";
import { keepPublishedDownloads } from "./scripts/published-downloads.ts";
import sitemap from "@astrojs/sitemap";
import { legacyRedirects } from "./src/data/legacy.ts";
import { getSitemapLastModified } from "./src/data/sitemap-lastmod.ts";

const siteUrl = "https://montessori-allgaeu.de";
const legacyPaths = new Set(
  Object.keys(legacyRedirects).map((path) => new URL(`/${path}/`, siteUrl).pathname),
);
const hiddenPaths = new Set([...legacyPaths, "/redaktion/"]);
const isHiddenPath = (pathname) => hiddenPaths.has(pathname) || pathname.startsWith("/social/");

export default defineConfig({
  site: siteUrl,
  output: "static",
  trailingSlash: "always",
  image: {
    service: sharpImageService({
      avif: { quality: 60, effort: 6 },
      webp: { quality: 82, effort: 6 },
    }),
  },
  integrations: [
    {
      name: "monte-published-downloads",
      hooks: {
        "astro:build:done": ({ dir }) =>
          keepPublishedDownloads(
            fileURLToPath(dir),
            fileURLToPath(new URL("./src/content/downloads/", import.meta.url)),
          ),
      },
    },
    sitemap({
      filter: (page) => !isHiddenPath(new URL(page).pathname),
      serialize: (item) => ({
        ...item,
        lastmod: getSitemapLastModified(item.url),
      }),
    }),
  ],
  vite: {
    server: {
      host: "0.0.0.0",
      allowedHosts: ["terminal.local"],
    },
  },
});
