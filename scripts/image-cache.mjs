import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import astro from "astro/package.json" with { type: "json" };
import { imageOptions } from "./image-settings.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
export const renderer = hash(JSON.stringify([astro.version, sharp.versions, imageOptions]));
const cache = "node_modules/.astro/assets";
const filename = /^[a-zA-Z0-9._-]+\.(?:webp|avif|png|jpe?g)$/;
const manifest = "image-cache.json";

// Keep only derivatives Astro actually emitted, never the originals or unpublished uploads.
export async function publishImages(root, output = join(root, "dist")) {
  const images = {};
  const built = join(root, "dist/_astro");
  const emitted = new Set(await readdir(built));
  const local = output !== join(root, "dist");
  const variants = join(output, "_astro");
  if (local) await mkdir(variants, { recursive: true });
  for (const name of (await readdir(join(root, cache))).sort()) {
    if (!filename.test(name) || !emitted.has(name)) continue;
    const bytes = await readFile(join(built, name));
    images[name] = hash(bytes);
    if (local) await writeFile(join(variants, name), bytes);
  }
  await writeFile(join(output, manifest), JSON.stringify({ renderer, images }));
  if (local)
    for (const name of await readdir(variants)) {
      if (filename.test(name) && !Object.hasOwn(images, name)) await unlink(join(variants, name));
    }
}

// The live site is the durable fallback after a GitHub cache eviction.
// A miss, offline site or partial response must always fall back to Astro.
export async function seedImages(root, load) {
  const index = JSON.parse((await load(manifest)).toString());
  if (index.renderer !== renderer) return 0;
  const dir = join(root, cache);
  await mkdir(dir, { recursive: true });
  const existing = new Set(await readdir(dir));
  const entries = Object.entries(index.images);
  if (entries.length > 20000) throw new Error("Too many images");
  let restored = 0;
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      while (entries.length) {
        const [name, digest] = entries.pop();
        if (existing.has(name) || !filename.test(name) || !/^[a-f0-9]{64}$/.test(digest)) continue;
        try {
          const data = await load("_astro/" + name);
          if (data.length <= 25 * 1024 * 1024 && hash(data) === digest) {
            await writeFile(join(dir, name), data, { flag: "wx" });
            restored++;
          }
        } catch {
          /* Leave existing entries and regenerate missing files at build time. */
        }
      }
    }),
  );
  return restored;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv[2] === "key") process.stdout.write(renderer);
  else if (process.argv[2] === "publish") await publishImages(".");
  else if (process.argv[2] === "seed") {
    const signal = AbortSignal.timeout(30000);
    try {
      const count = await seedImages(".", async (path) => {
        const response = await fetch("https://montessori-allgaeu.de/" + path, {
          redirect: "error",
          signal,
        });
        if (!response.ok) throw new Error("No matching image");
        return Buffer.from(await response.arrayBuffer());
      });
      process.stdout.write(`Bildvarianten von der Website: ${count}\n`);
    } catch {
      console.warn("Kein veröffentlichtes Bildverzeichnis verfügbar.");
    }
  } else throw new Error("Unknown image cache command");
}
