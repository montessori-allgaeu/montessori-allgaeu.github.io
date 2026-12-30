import { randomBytes } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { openCandidate, sealCandidate } from "./private-artifact";
import { publishImages, seedImages } from "./image-cache.mjs";

it("keeps the release private until the same attempt and commit are confirmed", async () => {
  const key = randomBytes(32).toString("base64url");
  const release = "a".repeat(40);
  const archive = Buffer.from("pending content");
  const sealed = await sealCandidate(archive, key, release);
  expect(sealed).not.toContain("pending content");
  expect(Buffer.from(await openCandidate(sealed, key, release))).toEqual(archive);
  await expect(openCandidate(sealed, key, "b".repeat(40))).rejects.toThrow();
  await expect(
    openCandidate(sealed, randomBytes(32).toString("base64url"), release),
  ).rejects.toThrow();
});

it("restores only compatible published image variants with verified bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "monte-images-"));
  try {
    const cache = join(root, "node_modules/.astro/assets");
    const dist = join(root, "dist/_astro");
    await mkdir(cache, { recursive: true });
    await mkdir(dist, { recursive: true });
    for (const name of ["ok.webp", "bad.avif", "old.webp", "existing.webp"]) {
      await writeFile(join(cache, name), "local");
      if (name !== "old.webp") await writeFile(join(dist, name), "published");
    }
    await publishImages(root);
    const manifest = JSON.parse(await readFile(join(root, "dist/image-cache.json"), "utf8"));
    expect(Object.keys(manifest.images)).toEqual(["bad.avif", "existing.webp", "ok.webp"]);
    await rm(join(cache, "ok.webp"));
    await rm(join(cache, "bad.avif"));
    manifest.images["../escape.webp"] = manifest.images["ok.webp"];
    const load = async (path: string) =>
      Buffer.from(
        path === "image-cache.json"
          ? JSON.stringify(manifest)
          : path === "_astro/bad.avif"
            ? "different"
            : "published",
      );
    expect(await seedImages(root, load)).toBe(1);
    expect(await readFile(join(cache, "ok.webp"), "utf8")).toBe("published");
    expect(await readFile(join(cache, "existing.webp"), "utf8")).toBe("local");
    await expect(readFile(join(cache, "bad.avif"))).rejects.toThrow();
    await expect(readFile(join(cache, "../escape.webp"))).rejects.toThrow();
    manifest.renderer = "old";
    await rm(join(cache, "ok.webp"));
    expect(await seedImages(root, load)).toBe(0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
