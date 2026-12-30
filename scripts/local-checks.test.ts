import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  checked,
  confirmedPush,
  git,
  invalidate,
  record,
  snapshot,
  statusDescription,
  trustedStatus,
} from "./local-checks";
import { checkScope } from "./check-scope";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reuses only successful checks of the same complete tree and baseline", async () => {
  const root = await mkdtemp(join(tmpdir(), "monte-local-"));
  try {
    git(root, "init", "--quiet");
    git(root, "config", "user.name", "Test");
    git(root, "config", "user.email", "test@example.invalid");
    git(root, "config", "commit.gpgSign", "false");
    const file = join(root, "README.md");
    await writeFile(file, "A");
    git(root, "add", ".");
    git(root, "commit", "-qm", "Base");
    const base = git(root, "rev-parse", "HEAD");
    await writeFile(file, "B");
    expect(snapshot(root)).toBeUndefined();
    git(root, "add", ".");
    const tree = snapshot(root)!;
    expect(await checkScope(root, base, "HEAD", tree)).toBe("content");
    record(root, tree, "content", base);
    git(root, "commit", "-qm", "Text");
    expect(snapshot(root)).toBe(tree);
    expect(checked(root, tree, "content", base)).toBe("content");
    expect(checked(root, tree, "content", "another")).toBeUndefined();
    expect(checked(root, tree, "full", base)).toBeUndefined();
    record(root, tree, "full");
    expect(checked(root, tree, "website", base)).toBe("full");
    await writeFile(join(root, "new.ts"), "");
    expect(snapshot(root)).toBeUndefined();
    expect(() => record(root, tree, "full")).toThrow();
    git(root, "add", ".");
    expect(checked(root, snapshot(root)!, "full", base)).toBeUndefined();
    invalidate(root, tree);
    expect(checked(root, tree, "content", base)).toBeUndefined();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("accepts only a current owner result covering all changes", () => {
  const result = {
    context: "monte/local-checks",
    state: "success",
    created_at: new Date().toISOString(),
    description: statusDescription("website", "a"),
    creator: { id: 305887578 },
  };
  expect(trustedStatus([result], "website", "a")).toBe(true);
  expect(trustedStatus([result], "website", "b")).toBe(false);
  expect(trustedStatus([result], "full", "a")).toBe(false);
  for (const change of [
    { state: "failure" },
    { creator: { id: 1 } },
    { created_at: new Date(0).toISOString() },
  ])
    expect(trustedStatus([{ ...result, ...change }, result], "website", "a")).toBe(false);
  expect(trustedStatus([], "full", "a")).toBe(false);
});

it("never shortens PR, manual, stale or unverifiable production checks", async () => {
  const head = "a".repeat(40);
  const api = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        {
          context: "monte/local-checks",
          creator: { id: 305887578 },
          state: "success",
          description: "full",
          created_at: new Date().toISOString(),
        },
      ]),
    )
    .mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", api);
  vi.stubEnv("GITHUB_REF", "refs/heads/main");
  vi.stubEnv("GITHUB_REPOSITORY", "montessori-allgaeu/montessori-allgaeu.github.io");
  vi.stubEnv("GITHUB_ACTOR_ID", "305887578");
  vi.stubEnv("GITHUB_SHA", head);
  vi.stubEnv("MONTE_STATUS_TOKEN", "fixture");
  for (const event of ["pull_request", "workflow_dispatch"]) {
    vi.stubEnv("GITHUB_EVENT_NAME", event);
    expect(await confirmedPush(head, "full", "b")).toBe(false);
  }
  vi.stubEnv("GITHUB_EVENT_NAME", "push");
  expect(await confirmedPush("other", "full", "b")).toBe(false);
  expect(api).not.toHaveBeenCalled();
  expect(await confirmedPush(head, "full", "b")).toBe(true);
  expect(api.mock.calls[0][0]).toContain("/commits/" + head + "/statuses");
  expect(await confirmedPush(head, "full", "b")).toBe(false);
});
