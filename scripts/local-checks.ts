import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { Scope } from "./check-scope";

const lifetime = 60 * 60 * 1000;
const context = "monte/local-checks";
const repository = "montessori-allgaeu/montessori-allgaeu.github.io";

export function git(root: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

// A staged tree survives commit and fast-forward across worktrees. Never certify
// a partial index or a working copy with additional source files.
export function snapshot(root: string) {
  if (
    git(root, "diff", "--name-only", "-z", "--") ||
    git(root, "ls-files", "--others", "--exclude-standard", "-z")
  )
    return;
  return git(root, "write-tree");
}

type Receipt = { tree: string; scope: Scope; base?: string; node: string; time: number };

function file(root: string, tree: string) {
  return resolve(root, git(root, "rev-parse", "--git-common-dir"), "monte-checks", tree);
}

export function invalidate(root: string, tree: string) {
  rmSync(file(root, tree), { force: true });
}

export function record(root: string, tree: string, scope: Scope, base?: string) {
  if (snapshot(root) !== tree) throw new Error("Arbeitsstand während der Prüfung geändert.");
  const receipt: Receipt = { tree, scope, base, node: process.version, time: Date.now() };
  const path = file(root, tree);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(receipt), { mode: 0o600 });
}

function fresh(time: number) {
  const age = Date.now() - time;
  return Number.isFinite(age) && age >= 0 && age < lifetime;
}

export function checked(root: string, tree: string, scope: Scope, base: string): Scope | undefined {
  try {
    const saved: Receipt = JSON.parse(readFileSync(file(root, tree), "utf8"));
    if (saved.tree !== tree || saved.node !== process.version || !fresh(saved.time)) return;
    if (saved.scope === "full" || (saved.scope === scope && saved.base === base))
      return saved.scope;
  } catch {
    // No readable proof is equivalent to an unchecked tree.
  }
}

export function statusDescription(scope: Scope, base: string) {
  return scope === "full" ? "full" : `${scope} from ${base}`;
}

type Status = {
  context: string;
  state: string;
  description: string;
  creator: { id: number };
  created_at: string;
};

export function trustedStatus(statuses: Status[], scope: Scope, base: string) {
  const latest = statuses.find((item) => item.context.toLowerCase() === context);
  return (
    latest?.state === "success" &&
    latest.creator.id === 305887578 &&
    fresh(Date.parse(latest.created_at)) &&
    (latest.description === "full" || latest.description === statusDescription(scope, base))
  );
}

// Only an owner push of this exact main commit may reuse a local result.
// A missing, delayed or unavailable status selects normal GitHub checks.
export async function confirmedPush(head: string, scope: Scope, base: string) {
  const env = process.env;
  if (
    env.GITHUB_EVENT_NAME !== "push" ||
    env.GITHUB_REF !== "refs/heads/main" ||
    env.GITHUB_REPOSITORY !== repository ||
    env.GITHUB_SHA !== head ||
    env.GITHUB_ACTOR_ID !== "305887578" ||
    !env.MONTE_STATUS_TOKEN
  )
    return false;
  try {
    const response = await fetch(
      `https://api.github.com/repos/${repository}/commits/${head}/statuses?per_page=100`,
      {
        headers: { authorization: `Bearer ${env.MONTE_STATUS_TOKEN}` },
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      },
    );
    return response.ok && trustedStatus(await response.json(), scope, base);
  } catch {
    return false;
  }
}

// Called only after an explicitly authorized successful push. Never change the
// user's active gh account or pass the credential to build or test processes.
export async function reportPush(head: string, scope: Scope, base: string) {
  const token = execFileSync(
    "gh",
    ["auth", "token", "--hostname", "github.com", "--user", "montessori-allgaeu"],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      env: { ...process.env, GH_TOKEN: undefined, GITHUB_TOKEN: undefined },
    },
  ).trim();
  const response = await fetch(`https://api.github.com/repos/${repository}/statuses/${head}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      context,
      state: "success",
      description: statusDescription(scope, base),
    }),
  });
  if (!response.ok || !trustedStatus([await response.json()], scope, base))
    throw new Error("GitHub hat den Prüfstatus nicht bestätigt.");
}
