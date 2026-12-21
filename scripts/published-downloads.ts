import { readdir, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { downloadsSchema } from "../src/admin/content-schemas";

/** Astro copies public/ wholesale. Keep only listed PDFs in the release, never edit the originals. */
export async function keepPublishedDownloads(output: string, metadata: string) {
  const listed = new Set<string>();
  for (const name of await readdir(metadata)) {
    if (!name.endsWith(".yml")) continue;
    const download = downloadsSchema.parse(parse(await readFile(join(metadata, name), "utf8")));
    listed.add(download.file);
  }
  const directory = join(output, "downloads");
  for (const name of await readdir(directory)) {
    if (name.toLowerCase().endsWith(".pdf") && !listed.has("/downloads/" + name))
      await unlink(join(directory, name));
  }
}
