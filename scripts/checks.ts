import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { publishImages, seedImages } from "./image-cache.mjs";
import { availableParallelism } from "node:os";
import { checkScope, type Scope } from "./check-scope";
import { checked, git, invalidate, record, snapshot } from "./local-checks";

const root = process.cwd();
const hosted = !!process.env.CI;
const local = !hosted && !process.env.GITHUB_ACTIONS;
const mode = process.argv[2];
const tree = local && mode !== "release" ? snapshot(root) : undefined;
let base: string | undefined;
let scope: Scope | "release";
if (mode === "changed") {
  scope = "full";
  if (tree) {
    try {
      base = git(root, "rev-parse", "refs/remotes/origin/main");
      scope = await checkScope(root, base, "HEAD", tree);
    } catch {
      console.warn("Keine sichere Basis. Alle Prüfungen laufen.");
    }
  }
} else if (mode === "push") {
  if (!tree || tree !== git(root, "rev-parse", "HEAD^{tree}"))
    throw new Error("Vor der Push-Prüfung alle Änderungen committen und den Arbeitsstand prüfen.");
  base = git(root, "rev-parse", "refs/remotes/origin/main");
  scope = await checkScope(root, base);
  if (checked(root, tree, scope, base)) {
    process.stdout.write(`Bereits geprüft: ${tree} (${scope}).\n`);
    process.exit(0);
  }
} else if (mode === "full" || mode === "content" || mode === "website" || mode === "release") {
  scope = mode;
} else throw new Error("Unbekannter Prüfumfang.");
if (tree) invalidate(root, tree);

const started = performance.now();
// Keep a single private, disposable snapshot across fresh Codex worktrees.
const images =
  local && scope !== "release"
    ? resolve(root, git(root, "rev-parse", "--git-common-dir"), "monte-images")
    : undefined;
if (images) {
  const count = await seedImages(root, (file) => readFile(resolve(images, file))).catch(() => 0);
  if (count) process.stdout.write(`Lokale Bildvarianten übernommen: ${count}\n`);
}
const failed: string[] = [];
function run(command: string) {
  return new Promise<void>((done) => {
    const [executable, ...args] = command.split(" ");
    const start = performance.now();
    const child = spawn(executable, args, { stdio: "inherit" });
    child.on("error", (error) => console.error(error.message));
    child.on("close", (code) => {
      if (code !== 0) failed.push(command);
      process.stdout.write(`[${((performance.now() - start) / 1000).toFixed(1)}s] ${command}\n`);
      done();
    });
  });
}
async function series(...commands: string[]) {
  for (const command of commands) {
    if (failed.length) return;
    await run(command);
  }
}

const site = "npm run build";
const admin = "npm run build:admin";
const browser = `playwright test --config admin/playwright.config.ts --forbid-only --workers=${hosted ? 2 : Math.min(5, Math.max(1, Math.floor(availableParallelism() / 2)))}`;
const types = ["admin", "worker"].map(
  (name) =>
    `tsc -p ${name}/tsconfig.json --noEmit` +
    (local ? ` --incremental --tsBuildInfoFile node_modules/.cache/${name}.tsbuildinfo` : ""),
);
const style = [
  "prettier --check ." + (local ? " --cache --cache-strategy content" : ""),
  "eslint ." +
    (local ? " --cache --cache-location node_modules/.cache/eslint --cache-strategy content" : ""),
];
process.stdout.write(`Prüfumfang: ${scope}\n`);
if (scope === "release") {
  await Promise.all([run(site), run(admin)]);
} else {
  // Avoid competing Astro writers. Limit concurrent process-heavy suites on
  // smaller CI hosts, where the publishing fixtures also spawn Git and Node.
  const full = scope === "full";
  if (hosted) {
    await Promise.all([series(...style), series(...types), series("npm run check")]);
    await series("vitest run --allowOnly=false --maxWorkers=2");
    if (full)
      await Promise.all([
        series("npm run test:worker -- --allowOnly=false"),
        series("npm run test:dev"),
      ]);
    await Promise.all([series(site), series(admin, ...(full ? [browser] : []))]);
  } else {
    await Promise.all([
      series(...style),
      series(...types),
      series("npm run check", site),
      series(admin, ...(full ? [browser] : [])),
      series("vitest run --allowOnly=false --maxWorkers=3").then(async () => {
        if (full)
          await Promise.all([
            series("npm run test:worker -- --allowOnly=false"),
            series("npm run test:dev"),
          ]);
      }),
    ]);
  }
}
await series("node scripts/check-static-assets.mjs", "npm run check:email-exposure");
if (failed.length) throw new Error(`Fehlgeschlagen: ${failed.join(", ")}`);
if (images)
  await publishImages(root, images).catch(() => console.warn("Bildcache nicht gespeichert."));
if (tree && scope !== "release" && (scope === "full" || base)) record(root, tree, scope, base);
process.stdout.write(`Gesamtdauer: ${((performance.now() - started) / 1000).toFixed(1)}s\n`);
