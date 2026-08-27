import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import type { Database } from "@/types/database";

const authorEmail = process.env.DEMO_AUTHOR_EMAIL!;
const authorPassword = process.env.DEMO_AUTHOR_PASSWORD!;
const visitorEmail = process.env.DEMO_VISITOR_EMAIL!;
const visitorPassword = process.env.DEMO_VISITOR_PASSWORD!;
const draftAssetId = crypto.randomUUID();
const admin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

test.beforeAll(async () => {
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
  const author = users.data.users.find(
    (user) => user.email === process.env.DEMO_AUTHOR_EMAIL,
  );
  if (!author) throw new Error("Seeded author is missing");

  const result = await admin.from("assets").insert({
    id: draftAssetId,
    owner_id: author.id,
    storage_path: `${author.id}/test/${draftAssetId}/1x1.webp`,
    delivery_path: `/api/assets/${draftAssetId}`,
    mime: "image/webp",
    width: 1,
    height: 1,
    bytes: 1,
    sha256: "a".repeat(64),
    renditions: [
      {
        src: `/api/assets/${draftAssetId}?width=1`,
        width: 1,
        height: 1,
        bytes: 1,
        sha256: "a".repeat(64),
      },
    ],
    lifecycle: "draft",
  });
  if (result.error) throw result.error;
});

test.afterAll(async () => {
  await admin.from("assets").delete().eq("id", draftAssetId);
});

async function installToolCapture(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, unknown>();
    Object.defineProperty(window, "__pagepatchAuthorTools", {
      configurable: true,
      value: tools,
    });
    Object.defineProperty(Document.prototype, "modelContext", {
      configurable: true,
      get() {
        return {
          async registerTool(
            tool: { name: string },
            options?: { signal?: AbortSignal },
          ) {
            tools.set(tool.name, tool);
            options?.signal?.addEventListener(
              "abort",
              () => tools.delete(tool.name),
              { once: true },
            );
          },
        };
      },
    });
  });
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Continue as author" }).click();
}

async function expectDecisionDenials(
  page: Page,
  expectedStatus: number,
  expectedCode: "UNAUTHENTICATED" | "FORBIDDEN",
) {
  const attempts = await page.evaluate(async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    return Promise.all(
      ["approve", "reject", "restore"].map(async (decision) => {
        const response = await fetch(`/api/changesets/${id}/${decision}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            decision === "approve"
              ? { expected_draft_version: 0, manifest_hash: "a".repeat(64) }
              : decision === "reject"
                ? { expected_draft_version: 0 }
                : {},
          ),
        });
        return { decision, status: response.status, body: await response.json() };
      }),
    );
  });

  for (const attempt of attempts) {
    expect(attempt).toMatchObject({
      status: expectedStatus,
      body: { error: { code: expectedCode } },
    });
  }
}

test("anonymous visitors have no author tools or private access", async ({
  page,
}) => {
  await installToolCapture(page);
  await page.goto("/");

  expect(
    await page.evaluate(
      () =>
        (
          window as typeof window & { __pagepatchAuthorTools: Map<string, unknown> }
        ).__pagepatchAuthorTools.size,
    ),
  ).toBe(0);

  const probe = await page.evaluate(async () => {
    const response = await fetch("/api/webmcp/author-probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return { status: response.status, body: await response.json() };
  });
  expect(probe).toMatchObject({
    status: 401,
    body: { error: { code: "UNAUTHENTICATED" } },
  });

  const forgedDraft = await page.evaluate(async () => {
    const response = await fetch("/api/webmcp/changesets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Forged anonymous draft" }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(forgedDraft).toMatchObject({
    status: 401,
    body: { error: { code: "UNAUTHENTICATED" } },
  });
  await expectDecisionDenials(page, 401, "UNAUTHENTICATED");

  const asset = await page.request.get(`/api/assets/${draftAssetId}`);
  expect(asset.status()).toBe(401);

  await page.goto("/preview/00000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("visitor sessions remain unable to discover or invoke author tools", async ({
  page,
}) => {
  await installToolCapture(page);
  await login(page, visitorEmail, visitorPassword);

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Visitor session" })).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (
          window as typeof window & { __pagepatchAuthorTools: Map<string, unknown> }
        ).__pagepatchAuthorTools.size,
    ),
  ).toBe(0);

  const probe = await page.evaluate(async () => {
    const response = await fetch("/api/webmcp/author-probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return { status: response.status, body: await response.json() };
  });
  expect(probe).toMatchObject({
    status: 403,
    body: { error: { code: "FORBIDDEN" } },
  });

  const forgedDraft = await page.evaluate(async () => {
    const response = await fetch("/api/webmcp/changesets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Forged visitor draft" }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(forgedDraft).toMatchObject({
    status: 403,
    body: { error: { code: "FORBIDDEN" } },
  });
  await expectDecisionDenials(page, 403, "FORBIDDEN");

  const asset = await page.request.get(`/api/assets/${draftAssetId}`);
  expect(asset.status()).toBe(403);

  const preview = await page.request.get(
    "/preview/00000000-0000-4000-8000-000000000001",
  );
  expect(preview.status()).toBe(404);
});

test("author tools use the live session and retained calls fail after logout", async ({
  page,
}) => {
  await installToolCapture(page);
  await login(page, authorEmail, authorPassword);

  await expect(page).toHaveURL("/author");
  await expect(page.getByTestId("author-tool-status")).toContainText(
    "12 author tools active",
  );

  const registeredNames = await page.evaluate(() =>
    [...(
      window as typeof window & {
        __pagepatchAuthorTools: Map<string, unknown>;
      }
    ).__pagepatchAuthorTools.keys()].sort(),
  );
  expect(registeredNames).toEqual([
    "analyze_image_candidate",
    "create_changeset",
    "create_preview",
    "edit_content",
    "get_author_session",
    "get_changeset_status",
    "get_content_constraints",
    "inspect_image_slot",
    "list_editable_regions",
    "prepare_image_upload",
    "resolve_image_proposal",
    "validate_changeset",
  ]);

  const toolResult = await page.evaluate(async () => {
    const tools = (
      window as typeof window & {
        __pagepatchAuthorTools: Map<
          string,
          { execute: (input: object, options?: object) => Promise<unknown> }
        >;
      }
    ).__pagepatchAuthorTools;
    const tool = tools.get("get_author_session");
    if (!tool) throw new Error("Author session tool was not registered");
    return tool.execute({}, {});
  });
  expect(toolResult).toMatchObject({
    ok: true,
    role: "author",
    capability: "draft-only",
  });
  await expect(page.getByTestId("author-tool-activity")).toContainText(
    "get_author_session · complete",
  );

  const wrongOrigin = await page.request.post("/api/webmcp/author-probe", {
    headers: {
      Origin: "https://evil.example",
      "Content-Type": "application/json",
    },
    data: {},
  });
  expect(wrongOrigin.status()).toBe(403);
  expect(await wrongOrigin.json()).toMatchObject({
    error: { code: "INVALID_ORIGIN" },
  });

  const wrongContentType = await page.evaluate(async () => {
    const response = await fetch("/api/webmcp/author-probe", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "{}",
    });
    return { status: response.status, body: await response.json() };
  });
  expect(wrongContentType).toMatchObject({
    status: 403,
    body: { error: { code: "INVALID_CONTENT_TYPE" } },
  });

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("author-tool-status")).toHaveCount(0);

  const staleCall = await page.evaluate(async () => {
    const response = await fetch("/api/webmcp/author-probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return { status: response.status, body: await response.json() };
  });
  expect(staleCall).toMatchObject({
    status: 401,
    body: { error: { code: "UNAUTHENTICATED" } },
  });
});
