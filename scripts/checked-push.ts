import { execFileSync } from "node:child_process";
import { checkScope } from "./check-scope";
import { checked, git, reportPush, snapshot } from "./local-checks";

const root = process.cwd();
const head = git(root, "rev-parse", "HEAD");
const base = git(root, "rev-parse", "refs/remotes/origin/main");
const tree = snapshot(root);
if (
  !tree ||
  tree !== git(root, "rev-parse", `${head}^{tree}`) ||
  git(root, "symbolic-ref", "HEAD") !== "refs/heads/main" ||
  head === base ||
  git(root, "remote", "get-url", "--push", "--all", "origin") !==
    "git@github-montessori:montessori-allgaeu/montessori-allgaeu.github.io.git"
)
  throw new Error(
    "Dieser Push verlangt ein sauberes main mit ausstehenden Änderungen und Monte als Ziel.",
  );
const result = checked(root, tree, await checkScope(root, base, head), base);
if (!result || git(root, "rev-parse", "HEAD") !== head || snapshot(root) !== tree)
  throw new Error("Aktueller Prüfnachweis fehlt. Zuerst npm run test:push ausführen.");
// Pin the source even if the local branch moves during the push. Never force.
execFileSync("git", ["push", "origin", `${head}:refs/heads/main`], { stdio: "inherit" });
try {
  await reportPush(head, result, base);
  process.stdout.write(`Lokale Prüfung für ${head} bestätigt.\n`);
} catch {
  console.warn("Push erfolgreich. GitHub prüft selbst, falls der lokale Nachweis fehlt.");
}
