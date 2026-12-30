import { env } from "cloudflare:workers";
import { reset, runInDurableObject } from "cloudflare:test";
import { exportJWK, exportPKCS8, generateKeyPair, SignJWT } from "jose";
import { parse } from "yaml";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import {
  contentDefinitions,
  getContentPath,
  mediaRepositoryPath,
  parseContent,
} from "../src/admin/content-model";
import type {
  AccessUser,
  Change,
  ChangeRequest,
  ContentRecord,
  EditableContentSnapshot,
  UploadResult,
} from "../src/admin/types";
import { Auth, type Session } from "./auth";
import type { Env } from "./env";
import { GitHub } from "./github";
import { Publishing } from "./publishing";
import { eventFixture } from "../tests/event-fixture";
import { Store } from "./store";

const sources = import.meta.glob<string>("../src/content/**/*.yml", {
  eager: true,
  query: "?raw",
  import: "default",
});
sources["../src/content/events/fixture.yml"] = JSON.stringify(eventFixture);
const contentFiles = Object.entries(sources).map(([path, text], index) => ({
  path: path.slice(3),
  text,
  sha: (index + 1).toString(16).padStart(40, "0"),
}));
const records: ContentRecord[] = contentDefinitions.flatMap((definition) =>
  contentFiles
    .filter((file) =>
      definition.singleton
        ? file.path === getContentPath(definition.collection, definition.singleton)
        : file.path.startsWith(`${definition.directory}/`),
    )
    .map((file) => {
      const id = file.path.slice(definition.directory.length + 1, -4);
      return {
        collection: definition.collection,
        id,
        version: file.sha,
        data: parseContent(definition.collection, id, parse(file.text)),
      };
    }),
);
const mediaPaths = [
  ...new Set(
    records.flatMap((record) => {
      const value = record.collection === "downloads" ? record.data.file : record.data.image;
      return typeof value === "string" ? [mediaRepositoryPath(record.collection, value)] : [];
    }),
  ),
];
const origin = "https://verwaltung.example.test";
const repository = "fixture/monte";
const head = "f".repeat(40);
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let privateKey: string;
let publicJwk: Awaited<ReturnType<typeof exportJWK>>;
let publishedCommit: string;
let mediaVersionOverride: string | undefined;
let dispatches: { ref: string; inputs: { change_id: string; attempt: string } }[];

beforeAll(async () => {
  keys = await generateKeyPair("RS256", { extractable: true });
  privateKey = await exportPKCS8(keys.privateKey);
  publicJwk = {
    ...(await exportJWK(keys.publicKey)),
    kid: "publishing-key",
    alg: "RS256",
    use: "sig",
  };
});
beforeEach(() => {
  dispatches = [];
  publishedCommit = "a".repeat(40);
  mediaVersionOverride = undefined;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.href === "https://token.actions.githubusercontent.com/.well-known/jwks")
      return Response.json({ keys: [publicJwk] });
    if (url.origin === "https://public.example.test" && url.pathname === "/version.json")
      return Response.json({ commit: publishedCommit });
    if (url.origin !== "https://api.github.com")
      throw new Error(`Unexpected network destination: ${url.origin}`);
    if (url.pathname === "/app/installations/2/access_tokens")
      return Response.json({
        token: "fixture-installation-token",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      });
    if (url.pathname.endsWith("/git/ref/heads/main"))
      return Response.json({ object: { sha: head } });
    if (url.pathname.endsWith(`/git/trees/${head}`))
      return Response.json({
        truncated: false,
        tree: [
          ...contentFiles.map(({ path, sha }) => ({ path, sha, mode: "100644", type: "blob" })),
          ...mediaPaths.map((path, index) => ({
            path,
            sha: mediaVersionOverride ?? (index + 1000).toString(16).padStart(40, "0"),
            mode: "100644",
            type: "blob",
          })),
        ],
      });
    if (url.pathname === "/graphql") {
      const query = JSON.parse(String(init?.body)).query as string;
      const blobs = Object.fromEntries(
        [...query.matchAll(/(b\d+): object\(oid: "([a-f0-9]+)"\)/g)].map(([, alias, sha]) => {
          const file = contentFiles.find((entry) => entry.sha === sha)!;
          return [
            alias,
            { oid: sha, text: file.text, byteSize: new TextEncoder().encode(file.text).length },
          ];
        }),
      );
      return Response.json({ data: { repository: blobs } });
    }
    if (url.pathname.endsWith("/actions/workflows/publish.yml/dispatches")) {
      dispatches.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected GitHub path: ${url.pathname}`);
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await reset();
});

function user(role: AccessUser["role"] = "content-manager"): AccessUser {
  return {
    id: crypto.randomUUID(),
    name: "Publishing fixture",
    role,
    active: true,
    createdAt: new Date().toISOString(),
    passkeyCount: 1,
  };
}
function session(account: AccessUser): Session {
  return {
    id: crypto.randomUUID(),
    userId: account.id,
    csrfToken: crypto.randomUUID(),
    createdAt: Date.now(),
    lastSeen: Date.now(),
    verifiedAt: Date.now(),
  };
}
function change(
  record = records.find((record) => record.collection === "events" && record.id === "fixture")!,
): ChangeRequest {
  return {
    requestId: crypto.randomUUID(),
    mutations: [
      {
        collection: record.collection,
        id: record.id,
        baseVersion: record.version,
        data: structuredClone(record.data),
      },
    ],
    uploadIds: [],
  };
}
type Context = {
  publishing: Publishing;
  github: GitHub;
  store: Store;
  auth: Auth;
  storage: DurableObjectStorage;
};
async function withPublishing(callback: (context: Context) => Promise<void>) {
  return runInDurableObject(
    env.ADMIN.getByName(crypto.randomUUID()),
    async (_instance, context) => {
      const settings: Env = {
        ...env,
        ADMIN_ORIGIN: origin,
        PUBLIC_SITE_URL: "https://public.example.test",
        GITHUB_REPOSITORY: repository,
        GITHUB_REPOSITORY_ID: "123",
        GITHUB_OIDC_SUB: "repo:fixture@42/monte@123:ref:refs/heads/main",
        GITHUB_APP_ID: "1",
        GITHUB_INSTALLATION_ID: "2",
        GITHUB_APP_PRIVATE_KEY: privateKey,
      };
      const store = new Store(context.storage.sql);
      const auth = new Auth(store, settings);
      const github = new GitHub(settings);
      const publishing = new Publishing(store, settings, github, auth, context.storage);
      try {
        await callback({ publishing, github, store, auth, storage: context.storage });
      } finally {
        await context.storage.deleteAlarm();
      }
    },
  );
}
function pdfRequest(replace?: string, baseVersion?: string) {
  const data = new FormData();
  data.set("kind", "downloads");
  data.set(
    "file",
    new File(["%PDF-1.7\nfixture\n%%EOF"], "fixture.pdf", { type: "application/pdf" }),
  );
  if (replace) data.set("replace", replace);
  if (baseVersion) data.set("baseVersion", baseVersion);
  return new Request(`${origin}/api/uploads`, { method: "POST", body: data });
}

function imageRequest(
  extension: "jpg" | "png" | "webp",
  replace: string,
  baseVersion?: string,
  kind = "team",
) {
  const signatures = {
    jpg: [0xff, 0xd8, 0xff],
    png: [137, 80, 78, 71, 13, 10, 26, 10],
    webp: [82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80],
  };
  const data = new FormData();
  data.set("kind", kind);
  data.set("file", new File([new Uint8Array(signatures[extension])], `portrait.${extension}`));
  data.set("replace", replace);
  if (baseVersion) data.set("baseVersion", baseVersion);
  return new Request(`${origin}/api/uploads`, { method: "POST", body: data });
}

test.each(
  (["team", "parentCouncil"] as const).flatMap((kind) =>
    ["jpg", "jpeg", "png", "webp"].flatMap((originalExtension) =>
      (["jpg", "png", "webp"] as const).map((extension) => ({
        kind,
        originalExtension,
        extension,
      })),
    ),
  ),
)(
  "replaces $kind $originalExtension portraits with $extension and preserves uploaded bytes",
  async ({ kind, originalExtension, extension }) => {
    await withPublishing(async ({ publishing, github, store }) => {
      const owner = user();
      const snapshot = await github.snapshot();
      const source = snapshot.records.find(
        (entry) => entry.collection === kind && entry.data.image,
      )!;
      const oldPath = mediaRepositoryPath(kind, source.data.image as string);
      const original = (source.data.image as string).replace(/\.[^.]+$/, `.${originalExtension}`);
      const originalPath = mediaRepositoryPath(kind, original);
      snapshot.files.set(originalPath, { ...snapshot.files.get(oldPath)!, path: originalPath });
      const record = { ...source, data: { ...source.data, image: original } };
      snapshot.records = snapshot.records.map((entry) => (entry === source ? record : entry));
      vi.spyOn(github, "snapshot").mockResolvedValue(snapshot);
      const baseline = await (await publishing.content()).json<EditableContentSnapshot>();
      const upload = await (
        await publishing.upload(
          imageRequest(extension, original, baseline.mediaVersions[original], kind),
          owner,
        )
      ).json<UploadResult>();
      const sameFormat = originalExtension.replace("jpeg", "jpg") === extension;
      if (sameFormat) expect(upload.value).toBe(original);
      else {
        expect(upload.value).not.toBe(original);
        expect(upload.value).toMatch(new RegExp(`\\.${extension}$`));
      }
      const preview = await publishing.uploadPreview(upload.id, owner);
      expect(preview.headers.get("content-type")).toBe(
        extension === "jpg" ? "image/jpeg" : `image/${extension}`,
      );
      expect(await preview.arrayBuffer()).toEqual(await env.UPLOADS.get(upload.id, "arrayBuffer"));
      const input = change(record);
      input.mutations[0].data.image = upload.value;
      input.uploadIds = [upload.id];
      store.put(`user:${owner.id}`, owner);
      const response = await publishing.submit(input, owner, session(owner));
      expect(response.status).toBe(202);
      expect(store.list("change:")).toHaveLength(1);
      const saved = await response.json<Change>();
      await publishing.tick();
      const operation = await (
        await run(publishing, await runnerRequest(saved.id, dispatches.at(-1)!.inputs.attempt))
      ).json<{ uploads: { path: string; baseVersion: string | null; replacement?: unknown }[] }>();
      expect(operation.uploads[0]).toMatchObject({
        path: mediaRepositoryPath(kind, upload.value),
        baseVersion: sameFormat ? baseline.mediaVersions[original] : null,
      });
      expect(operation.uploads[0].replacement).toEqual(
        sameFormat
          ? undefined
          : {
              path: originalPath,
              baseVersion: baseline.mediaVersions[original],
            },
      );
    });
  },
);

test("checks the original portrait baseline before staging a different format", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    const baseline = await (await publishing.content()).json<EditableContentSnapshot>();
    const original = baseline.records.find(
      (entry) => entry.collection === "team" && String(entry.data.image).endsWith(".webp"),
    )!.data.image as string;
    await expect(publishing.upload(imageRequest("png", original), owner)).rejects.toMatchObject({
      status: 409,
      code: "media_conflict",
    });
    mediaVersionOverride = "e".repeat(40);
    await expect(
      publishing.upload(imageRequest("jpg", original, baseline.mediaVersions[original]), owner),
    ).rejects.toMatchObject({ status: 409, code: "media_conflict" });
    await expect(
      publishing.upload(
        imageRequest("png", "../../assets/images/team/missing.webp", "a".repeat(40)),
        owner,
      ),
    ).rejects.toMatchObject({ status: 409, code: "replace_missing" });
    expect(store.list("upload:")).toHaveLength(0);
  });
});

test("refuses a format-changing portrait replacement when the source changes after upload", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    const baseline = await (await publishing.content()).json<EditableContentSnapshot>();
    const record = baseline.records.find(
      (entry) => entry.collection === "team" && String(entry.data.image).endsWith(".webp"),
    )!;
    const original = record.data.image as string;
    const upload = await (
      await publishing.upload(
        imageRequest("png", original, baseline.mediaVersions[original]),
        owner,
      )
    ).json<UploadResult>();
    mediaVersionOverride = "e".repeat(40);
    const input = change(record);
    input.mutations[0].data.image = upload.value;
    input.uploadIds = [upload.id];
    await expect(publishing.submit(input, owner, session(owner))).rejects.toMatchObject({
      status: 409,
      code: "media_conflict",
    });
    expect(store.list("change:")).toHaveLength(0);
  });
});

test("accepts an atomic edit and makes retries idempotent without queuing duplicate work", async () => {
  await withPublishing(async ({ publishing, store, storage }) => {
    const account = user();
    const input = change();
    input.mutations[0].data.title = "Neuer Testtermin";
    const firstResponse = await publishing.submit(input, account, session(account));
    expect(firstResponse.status).toBe(202);
    const first = await firstResponse.json<Change>();
    expect(first.status).toBe("queued");
    expect(first.saved?.mutations).toEqual(input.mutations);
    const listed = await publishing.list().json<{ changes: Change[] }>();
    expect(listed.changes[0].saved?.mutations[0].data.title).toBe("Neuer Testtermin");
    expect(Object.keys(listed.changes[0]).sort()).toEqual([
      "createdAt",
      "id",
      "saved",
      "status",
      "summary",
      "targets",
      "updatedAt",
    ]);
    expect(listed.changes[0]).not.toHaveProperty("attempt");
    expect(listed.changes[0]).not.toHaveProperty("ownerId");
    expect(listed.changes[0]).not.toHaveProperty("fingerprint");
    expect(await storage.getAlarm()).not.toBeNull();
    const repeated = await (
      await publishing.submit(input, account, session(account))
    ).json<Change>();
    expect(repeated.id).toBe(first.id);
    expect(store.list("change:")).toHaveLength(1);
    expect(store.list("audit:")).toHaveLength(1);
    input.mutations[0].data.title = "Changed request body";
    await expect(publishing.submit(input, account, session(account))).rejects.toMatchObject({
      status: 409,
      code: "request_reused",
    });
    expect(store.list("change:")).toHaveLength(1);
  });
});

test("rejects a stale record and cross-record invalid edits without persisting a partial operation", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const account = user();
    const stale = change();
    stale.mutations[0].baseVersion = "0".repeat(40);
    await expect(publishing.submit(stale, account, session(account))).rejects.toMatchObject({
      status: 409,
      code: "content_conflict",
    });
    const invalid = change(
      records.find((record) => record.collection === "afternoonProgramSettings")!,
    );
    invalid.mutations[0].data.activeSchoolYear = "2998/99";
    await expect(publishing.submit(invalid, account, session(account))).rejects.toMatchObject({
      status: 400,
      code: "content_invalid",
    });
    expect(store.list("change:")).toHaveLength(0);
    expect(store.list("audit:")).toHaveLength(0);
  });
});

test("content managers may edit donation copy but cannot change bank data; admins need fresh verification", async () => {
  await withPublishing(async ({ publishing }) => {
    const manager = user();
    for (const field of ["recipient", "bank", "iban", "bic"]) {
      const protectedChange = change(records.find((record) => record.collection === "donations")!);
      (
        protectedChange.mutations[0].data.directDonation as { account: Record<string, string> }
      ).account[field] = "Changed bank value";
      await expect(
        publishing.submit(protectedChange, manager, session(manager)),
      ).rejects.toMatchObject({ status: 403, code: "admin_required" });
    }
    const input = change(records.find((record) => record.collection === "donations")!);
    const donation = input.mutations[0].data.directDonation as { account: Record<string, string> };
    donation.account.recipient = "Changed recipient";
    const admin = user("admin");
    await expect(
      publishing.submit(input, admin, { ...session(admin), verifiedAt: Date.now() - 6 * 60_000 }),
    ).rejects.toMatchObject({ status: 428, code: "reauth_required" });
    expect((await publishing.submit(input, admin, session(admin))).status).toBe(202);
    const editorial = change(records.find((record) => record.collection === "donations")!);
    (
      editorial.mutations[0].data.directDonation as { account: Record<string, string> }
    ).account.purpose = "Für die Monte";
    expect((await publishing.submit(editorial, manager, session(manager))).status).toBe(202);
  });
});

test("uploads are private, belong to their uploader and can bind to only one change", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    store.put(`user:${owner.id}`, owner);
    const other = user();
    const upload = await (await publishing.upload(pdfRequest(), owner)).json<UploadResult>();
    expect(await env.UPLOADS.get(upload.id)).toContain("%PDF-1.7");
    await expect(publishing.uploadPreview(upload.id, other)).rejects.toMatchObject({
      status: 404,
      code: "upload_missing",
    });
    expect((await publishing.uploadPreview(upload.id, user("admin"))).status).toBe(200);
    const input = change(records.find((record) => record.collection === "downloads")!);
    input.mutations[0].data.file = upload.value;
    input.uploadIds = [upload.id];
    await expect(publishing.submit(input, other, session(other))).rejects.toMatchObject({
      status: 400,
      code: "upload_missing",
    });
    const result = await (await publishing.submit(input, owner, session(owner))).json<Change>();
    expect(store.get<{ changeId: string }>(`upload:${upload.id}`)?.changeId).toBe(result.id);
    expect(result.saved?.previews[upload.value]).toBe(`/api/uploads/${upload.id}`);
    expect(result.saved?.hasUploads).toBe(true);
    expect((await publishing.uploadPreview(upload.id, other)).status).toBe(200);
    await publishing.tick();
    const attempt = dispatches.at(-1)!.inputs.attempt;
    await run(publishing, await runnerRequest(result.id, attempt));
    const callback = await runnerRequest(result.id, attempt, "456", "1", "/status", "POST");
    await run(publishing, callback, { status: "committed", commit: publishedCommit });
    await run(publishing, callback, { status: "published", commit: publishedCommit });
    const published = (await publishing.list().json<{ changes: Change[] }>()).changes[0];
    expect(published.saved).toBeUndefined();
    expect(published.targets).toEqual(
      input.mutations.map(({ collection, id }) => ({ collection, id })),
    );
    await expect(
      publishing.submit({ ...input, requestId: crypto.randomUUID() }, owner, session(owner)),
    ).rejects.toMatchObject({ status: 400, code: "upload_missing" });
    expect(store.list("change:")).toHaveLength(1);
  });
});

test("refuses a PDF replacement when the original file changed after upload", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    const record = records.find((entry) => entry.collection === "downloads")!;
    const original = record.data.file as string;
    const baseline = await (await publishing.content()).json<EditableContentSnapshot>();
    const upload = await (
      await publishing.upload(pdfRequest(original, baseline.mediaVersions[original]), owner)
    ).json<UploadResult>();
    expect(upload.value).toBe(original);
    mediaVersionOverride = "e".repeat(40);
    const input = change(record);
    input.uploadIds = [upload.id];
    await expect(publishing.submit(input, owner, session(owner))).rejects.toMatchObject({
      status: 409,
      code: "media_conflict",
    });
    expect(store.list("change:")).toHaveLength(0);
    expect(store.get<{ changeId?: string }>(`upload:${upload.id}`)?.changeId).toBeUndefined();
  });
});

test("rejects stale or missing media baselines before staging a replacement", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    const baseline = await (await publishing.content()).json<EditableContentSnapshot>();
    const record = baseline.records.find((entry) => entry.collection === "downloads")!;
    const original = record.data.file as string;
    expect(baseline.mediaVersions[original]).toMatch(/^[a-f0-9]{40}$/);
    await expect(publishing.upload(pdfRequest(original), owner)).rejects.toMatchObject({
      status: 409,
      code: "media_conflict",
    });
    mediaVersionOverride = "e".repeat(40);
    await expect(
      publishing.upload(pdfRequest(original, baseline.mediaVersions[original]), owner),
    ).rejects.toMatchObject({ status: 409, code: "media_conflict" });
    expect(store.list("upload:")).toHaveLength(0);
    const latest = await (await publishing.content()).json<EditableContentSnapshot>();
    expect(
      (await publishing.upload(pdfRequest(original, latest.mediaVersions[original]), owner)).status,
    ).toBe(201);
  });
});

test("detects corrupted stored upload bytes", async () => {
  await withPublishing(async ({ publishing }) => {
    const owner = user();
    const upload = await (await publishing.upload(pdfRequest(), owner)).json<UploadResult>();
    await env.UPLOADS.put(upload.id, "changed bytes");
    await expect(publishing.uploadPreview(upload.id, owner)).rejects.toMatchObject({
      status: 503,
      code: "upload_integrity",
    });
  });
});

async function runnerRequest(
  changeId: string,
  attempt: string,
  runId = "456",
  runAttempt = "1",
  suffix = "",
  method = "GET",
) {
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    repository_id: "123",
    repository,
    ref: "refs/heads/main",
    workflow_ref: `${repository}/.github/workflows/publish.yml@refs/heads/main`,
    event_name: "workflow_dispatch",
    sub: "repo:fixture@42/monte@123:ref:refs/heads/main",
    run_id: runId,
    run_attempt: runAttempt,
    iss: "https://token.actions.githubusercontent.com",
    aud: origin,
    iat: now,
    exp: now + 300,
  })
    .setProtectedHeader({ alg: "RS256", kid: "publishing-key" })
    .sign(keys.privateKey);
  return new Request(`${origin}/api/publish/${changeId}${suffix}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "x-publish-attempt": attempt },
  });
}
async function run(publishing: Publishing, request: Request, body?: unknown) {
  return publishing.runner(request, new URL(request.url), body);
}
async function queued(publishing: Publishing, store: Store, account = user()) {
  store.put(`user:${account.id}`, account);
  const input = change();
  const result = await (await publishing.submit(input, account, session(account))).json<Change>();
  await publishing.tick();
  const dispatch = dispatches.at(-1)!;
  expect(dispatch.inputs.change_id).toBe(result.id);
  return { account, input, id: result.id, attempt: dispatch.inputs.attempt };
}

test("binds one dispatch nonce to one signed run and attempt before allowing callbacks", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const job = await queued(publishing, store);
    await expect(
      run(publishing, await runnerRequest(job.id, crypto.randomUUID())),
    ).rejects.toMatchObject({ status: 403, code: "publish_attempt" });
    await expect(
      run(publishing, await runnerRequest(job.id, job.attempt, "456", "1", "/status", "POST"), {
        status: "committed",
        commit: "a".repeat(40),
      }),
    ).rejects.toMatchObject({ status: 409, code: "publish_state" });
    const claim = await run(publishing, await runnerRequest(job.id, job.attempt));
    const key = claim.headers.get("x-monte-artifact-key");
    expect(key).toMatch(/^[a-zA-Z0-9_-]{43}$/);
    const claimed = await claim.json<{ id: string; mutations: unknown[] }>();
    expect(JSON.stringify(claimed)).not.toContain(key);
    expect(await publishing.list().text()).not.toContain(key);
    expect(
      (await run(publishing, await runnerRequest(job.id, job.attempt))).headers.get(
        "x-monte-artifact-key",
      ),
    ).toBe(key);
    expect(claimed.id).toBe(job.id);
    expect(claimed.mutations).toHaveLength(1);
    await expect(
      run(publishing, await runnerRequest(job.id, job.attempt, "457")),
    ).rejects.toMatchObject({ status: 409, code: "publish_claimed" });
    await expect(
      run(publishing, await runnerRequest(job.id, job.attempt, "456", "2")),
    ).rejects.toMatchObject({ status: 409, code: "publish_claimed" });
    expect((await run(publishing, await runnerRequest(job.id, job.attempt))).status).toBe(200);
  });
});

test("verifies live release before publication and keeps commit identity immutable", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const job = await queued(publishing, store);
    await run(publishing, await runnerRequest(job.id, job.attempt));
    const callback = await runnerRequest(job.id, job.attempt, "456", "1", "/status", "POST");
    await run(publishing, callback, { status: "committed", commit: "a".repeat(40) });
    await expect(
      run(publishing, callback, { status: "committed", commit: "b".repeat(40) }),
    ).rejects.toMatchObject({ status: 409, code: "commit_mismatch" });
    await expect(
      run(publishing, callback, {
        status: "published",
        commit: "a".repeat(40),
        releaseCommit: "b".repeat(40),
      }),
    ).rejects.toMatchObject({ status: 503, code: "not_live" });
    expect(store.get<Change>(`change:${job.id}`)?.status).toBe("committed");
    publishedCommit = "b".repeat(40);
    expect(
      (
        await run(publishing, callback, {
          status: "published",
          commit: "a".repeat(40),
          releaseCommit: publishedCommit,
        })
      ).status,
    ).toBe(200);
    expect(store.get<Change>(`change:${job.id}`)?.status).toBe("published");
    expect(store.get(`change:${job.id}`)).not.toHaveProperty("artifactKey");
    await expect(run(publishing, callback, { status: "failed" })).rejects.toMatchObject({
      status: 409,
      code: "publish_state",
    });
  });
});

test("checks owner permission again when a queued change is claimed", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const job = await queued(publishing, store);
    store.put(`user:${job.account.id}`, { ...job.account, active: false });
    await expect(run(publishing, await runnerRequest(job.id, job.attempt))).rejects.toMatchObject({
      status: 403,
      code: "publish_owner",
    });
    expect(store.get<Change>(`change:${job.id}`)?.status).toBe("queued");
  });
});

test("an admin retry preserves the original request identity and invalidates the earlier dispatch", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const job = await queued(publishing, store);
    await run(publishing, await runnerRequest(job.id, job.attempt));
    await run(publishing, await runnerRequest(job.id, job.attempt, "456", "1", "/status", "POST"), {
      status: "failed",
      commit: "a".repeat(40),
    });
    const admin = user("admin");
    store.put(`user:${admin.id}`, admin);
    expect((await publishing.retry(job.id, admin, session(admin))).status).toBe(202);
    const repeated = await (
      await publishing.submit(job.input, job.account, session(job.account))
    ).json<Change>();
    expect(repeated.id).toBe(job.id);
    expect(store.list("change:")).toHaveLength(1);
    await publishing.tick();
    const nextAttempt = dispatches.at(-1)!.inputs.attempt;
    expect(nextAttempt).not.toBe(job.attempt);
    await expect(run(publishing, await runnerRequest(job.id, job.attempt))).rejects.toMatchObject({
      status: 403,
      code: "publish_attempt",
    });
    const retried = await (
      await run(publishing, await runnerRequest(job.id, nextAttempt, "457"))
    ).json<{ commit: string }>();
    expect(retried.commit).toBe("a".repeat(40));
  });
});

test("refuses a retry after its required upload has expired instead of queuing doomed work", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    store.put(`user:${owner.id}`, owner);
    const upload = await (await publishing.upload(pdfRequest(), owner)).json<UploadResult>();
    const input = change(records.find((record) => record.collection === "downloads")!);
    input.mutations[0].data.file = upload.value;
    input.uploadIds = [upload.id];
    const saved = await (await publishing.submit(input, owner, session(owner))).json<Change>();
    await publishing.tick();
    const attempt = dispatches.at(-1)!.inputs.attempt;
    await run(publishing, await runnerRequest(saved.id, attempt));
    await run(publishing, await runnerRequest(saved.id, attempt, "456", "1", "/status", "POST"), {
      status: "failed",
    });
    const operation = store.get<Change>(`change:${saved.id}`)!;
    store.put(`change:${saved.id}`, {
      ...operation,
      updatedAt: new Date(Date.now() - 8 * 86400_000).toISOString(),
    });
    await publishing.tick();
    expect(store.get(`upload:${upload.id}`)).toBeUndefined();
    await expect(publishing.retry(saved.id, owner, session(owner))).rejects.toMatchObject({
      status: 410,
      code: "uploads_expired",
    });
    expect(store.get<Change>(`change:${saved.id}`)?.status).toBe("failed");
    const listed = (await publishing.list().json<{ changes: Change[] }>()).changes[0];
    expect(listed.retry).toEqual({ available: false, reason: "uploads_expired" });
    expect(listed.saved).toMatchObject({ hasUploads: true, uploadsExpired: true });
  });
});

test.each(["missing", "corrupt"])(
  "checks %s upload bytes before retrying without a commit",
  async (mode) => {
    await withPublishing(async ({ publishing, store }) => {
      const owner = user();
      store.put(`user:${owner.id}`, owner);
      const upload = await (await publishing.upload(pdfRequest(), owner)).json<UploadResult>();
      const input = change(records.find((record) => record.collection === "downloads")!);
      input.mutations[0].data.file = upload.value;
      input.uploadIds = [upload.id];
      const saved = await (await publishing.submit(input, owner, session(owner))).json<Change>();
      await publishing.tick();
      const attempt = dispatches.at(-1)!.inputs.attempt;
      await run(publishing, await runnerRequest(saved.id, attempt));
      await run(publishing, await runnerRequest(saved.id, attempt, "456", "1", "/status", "POST"), {
        status: "failed",
      });
      if (mode === "missing") await env.UPLOADS.delete(upload.id);
      else await env.UPLOADS.put(upload.id, "corrupt bytes");
      await expect(publishing.retry(saved.id, owner, session(owner))).rejects.toMatchObject({
        status: 410,
        code: "uploads_expired",
      });
      expect(store.get<Change>(`change:${saved.id}`)?.status).toBe("failed");
    });
  },
);

test("retries a committed change after temporary uploads expire using only its immutable commit", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const owner = user();
    store.put(`user:${owner.id}`, owner);
    const upload = await (await publishing.upload(pdfRequest(), owner)).json<UploadResult>();
    const input = change(records.find((record) => record.collection === "downloads")!);
    input.mutations[0].data.file = upload.value;
    input.uploadIds = [upload.id];
    const saved = await (await publishing.submit(input, owner, session(owner))).json<Change>();
    await publishing.tick();
    const attempt = dispatches.at(-1)!.inputs.attempt;
    await run(publishing, await runnerRequest(saved.id, attempt));
    const callback = await runnerRequest(saved.id, attempt, "456", "1", "/status", "POST");
    await run(publishing, callback, { status: "committed", commit: publishedCommit });
    await run(publishing, callback, { status: "failed", commit: publishedCommit });
    const failed = store.get<Change>(`change:${saved.id}`)!;
    store.put(`change:${saved.id}`, {
      ...failed,
      updatedAt: new Date(Date.now() - 8 * 86400_000).toISOString(),
    });
    await publishing.tick();
    expect(store.get(`upload:${upload.id}`)).toBeUndefined();
    const listed = (await publishing.list().json<{ changes: Change[] }>()).changes[0];
    expect(listed.retry).toEqual({ available: true });
    expect((await publishing.retry(saved.id, owner, session(owner))).status).toBe(202);
    await publishing.tick();
    const nextAttempt = dispatches.at(-1)!.inputs.attempt;
    const claimed = await (
      await run(publishing, await runnerRequest(saved.id, nextAttempt, "457"))
    ).json<{ commit: string; uploads: unknown[] }>();
    expect(claimed).toMatchObject({ commit: publishedCommit, uploads: [] });
    expect(store.get<Change>(`change:${saved.id}`)?.status).toBe("committed");
    const nextCallback = await runnerRequest(saved.id, nextAttempt, "457", "1", "/status", "POST");
    await run(publishing, nextCallback, { status: "published", commit: publishedCommit });
    expect(store.get<Change>(`change:${saved.id}`)?.status).toBe("published");
  });
});

test("rejects backwards runner callbacks and publication before the commit receipt", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const job = await queued(publishing, store);
    await run(publishing, await runnerRequest(job.id, job.attempt));
    const callback = await runnerRequest(job.id, job.attempt, "456", "1", "/status", "POST");
    await expect(
      run(publishing, callback, { status: "published", commit: publishedCommit }),
    ).rejects.toMatchObject({ status: 409, code: "publish_state" });
    expect(store.get<Change>(`change:${job.id}`)?.commit).toBeUndefined();
    await run(publishing, callback, { status: "committed", commit: publishedCommit });
    await expect(run(publishing, callback, { status: "checking" })).rejects.toMatchObject({
      status: 409,
      code: "publish_state",
    });
    expect(store.get<Change>(`change:${job.id}`)?.status).toBe("committed");
  });
});

test("accepts versioned deletion once and rejects missing, protected and program-breaking deletions", async () => {
  await withPublishing(async ({ publishing, store }) => {
    const account = user();
    const input = change();
    input.mutations[0].delete = true;
    const first = await (await publishing.submit(input, account, session(account))).json<Change>();
    expect(first).toMatchObject({
      status: "queued",
      deleted: true,
      saved: { mutations: [{ delete: true }] },
    });
    const repeated = await (
      await publishing.submit(input, account, session(account))
    ).json<Change>();
    expect(repeated.id).toBe(first.id);
    expect(store.list("change:")).toHaveLength(1);
    for (const record of records.filter(
      (item) =>
        item.collection === "contactSettings" ||
        item.collection === "donations" ||
        item.id === "absichtserklaerung-schule",
    )) {
      const invalid = change(record);
      invalid.mutations[0].delete = true;
      await expect(publishing.submit(invalid, account, session(account))).rejects.toMatchObject({
        status: 400,
        code: "deletion_invalid",
      });
    }
    const stale = change();
    stale.mutations[0].delete = true;
    stale.mutations[0].baseVersion = "0".repeat(40);
    await expect(publishing.submit(stale, account, session(account))).rejects.toMatchObject({
      status: 409,
    });
    const absent = change();
    absent.mutations[0] = {
      ...absent.mutations[0],
      id: "missing",
      baseVersion: null,
      delete: true,
    };
    await expect(publishing.submit(absent, account, session(account))).rejects.toMatchObject({
      status: 400,
    });
    const program = change();
    program.mutations = records
      .filter((record) => record.collection === "afternoonOffers")
      .map((record) => ({
        collection: record.collection,
        id: record.id,
        baseVersion: record.version,
        data: record.data,
        delete: true,
      }));
    await expect(publishing.submit(program, account, session(account))).rejects.toMatchObject({
      status: 400,
      code: "content_invalid",
    });
    expect(store.list("change:")).toHaveLength(1);
  });
});
