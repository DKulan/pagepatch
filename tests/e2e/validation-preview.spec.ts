import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import type { Database, Json } from "@/types/database";

const authorEmail = process.env.DEMO_AUTHOR_EMAIL!;
const authorPassword = process.env.DEMO_AUTHOR_PASSWORD!;

test.describe.configure({ mode: "serial" });

type Tool = {
  execute: (
    input: Record<string, unknown>,
    options?: { signal?: AbortSignal },
  ) => Promise<unknown>;
};

async function installTools(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, unknown>();
    Object.defineProperty(window, "__previewTools", { value: tools });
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

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(authorEmail);
  await page.getByLabel("Password").fill(authorPassword);
  await page.getByRole("button", { name: "Continue as author" }).click();
  await expect(page).toHaveURL("/author");
  await expect(page.getByTestId("author-tool-status")).toContainText(
    "12 author tools active",
  );
}

async function callTool(
  page: Page,
  name: string,
  input: Record<string, unknown>,
) {
  return page.evaluate(
    async ({ name: toolName, input: toolInput }) => {
      const tool = (
        window as typeof window & { __previewTools: Map<string, Tool> }
      ).__previewTools.get(toolName);
      if (!tool) throw new Error(`Missing tool ${toolName}`);
      return tool.execute(toolInput, {});
    },
    { name, input },
  );
}

async function getRegion(page: Page, pageSlug: string, key: string) {
  const result = (await callTool(page, "list_editable_regions", {
    page: pageSlug,
  })) as {
    regions: Array<{
      id: string;
      key: string;
      revision_id: string;
    }>;
  };
  const region = result.regions.find((candidate) => candidate.key === key);
  if (!region) throw new Error(`Missing region ${key}`);
  return region;
}

test("validation rejects a changeset pinned to a superseded base revision", async ({
  page,
}) => {
  await installTools(page);
  await login(page);

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
  );
  let changesetId: string | undefined;

  try {
    const created = (await callTool(page, "create_changeset", {
      title: "Superseded base fixture",
      summary: "Validation must reject stale immutable bases.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;
    const oldRevision = await admin
      .from("content_revisions")
      .select("data")
      .eq("id", "11800000-0000-4000-8000-000000000001")
      .single();
    if (oldRevision.error || !oldRevision.data) throw oldRevision.error;

    const inserted = await admin.from("changeset_items").insert({
      changeset_id: changesetId,
      region_id: "11000000-0000-4000-8000-000000000001",
      base_revision_id: "11800000-0000-4000-8000-000000000001",
      proposed_data: oldRevision.data.data,
    });
    if (inserted.error) throw inserted.error;

    const result = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as {
      status: string;
      validation: { valid: boolean; issues: Array<{ code: string }> };
    };
    expect(result.status).toBe("draft");
    expect(result.validation.valid).toBe(false);
    expect(result.validation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "REVISION_CONFLICT" }),
      ]),
    );
  } finally {
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});

test("validation rejects persisted missing claims and protected-region items", async ({
  page,
}) => {
  await installTools(page);
  await login(page);

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
  );
  let changesetId: string | undefined;

  try {
    const [monthly, annual] = await Promise.all([
      getRegion(page, "pricing", "pricing.monthly"),
      getRegion(page, "pricing", "pricing.annual"),
    ]);
    const [monthlyDetails, annualDetails] = (await Promise.all([
      callTool(page, "get_content_constraints", { region_id: monthly.id }),
      callTool(page, "get_content_constraints", { region_id: annual.id }),
    ])) as Array<{ region: { current_value: Record<string, unknown> } }>;
    const created = (await callTool(page, "create_changeset", {
      title: "Persisted validation boundary fixture",
      summary: "Direct database fixtures must still fail final validation.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;

    const inserted = await admin.from("changeset_items").insert([
      {
        changeset_id: changesetId,
        region_id: monthly.id,
        base_revision_id: monthly.revision_id,
        proposed_data: {
          ...monthlyDetails.region.current_value,
          claims: [
            { key: "onboarding_days", audience: "annual", value: 30 },
          ],
        } as Json,
      },
      {
        changeset_id: changesetId,
        region_id: annual.id,
        base_revision_id: annual.revision_id,
        proposed_data: annualDetails.region.current_value as Json,
      },
    ]);
    if (inserted.error) throw inserted.error;

    const result = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as {
      validation: { issues: Array<{ code: string; regions: string[] }> };
    };
    expect(result.validation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "MISSING_CLAIM",
          regions: ["pricing.monthly"],
        }),
        expect.objectContaining({
          code: "PROTECTED_REGION",
          regions: ["pricing.annual"],
        }),
      ]),
    );
    const status = await callTool(page, "get_changeset_status", {
      changeset_id: changesetId,
    });
    expect(new TextEncoder().encode(JSON.stringify(status)).byteLength).toBeLessThanOrEqual(
      1400,
    );
    expect(status).toMatchObject({
      changeset: {
        changed_region_count: 2,
        validation: { valid: false, issue_count: expect.any(Number) },
      },
    });
  } finally {
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});

test("edit and validation transitions serialize without producing a stale ready manifest", async ({
  page,
}) => {
  await installTools(page);
  await login(page);

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
  );
  let changesetId: string | undefined;

  try {
    const home = await getRegion(page, "home", "home.hero.copy");
    const created = (await callTool(page, "create_changeset", {
      title: "Edit validation race fixture",
      summary: "Exactly one concurrent transition may commit.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;
    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: home.id,
      expected_revision_id: home.revision_id,
      patch: { heading: "Initial valid draft heading" },
    });

    const outcomes = await page.evaluate(
      async ({ draftId, regionId, revisionId }) => {
        const validate = fetch("/api/webmcp/validate-changeset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ changeset_id: draftId }),
        }).then(async (response) => ({
          operation: "validate",
          status: response.status,
          body: await response.json(),
        }));
        const edit = fetch("/api/webmcp/edit-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            changeset_id: draftId,
            region_id: regionId,
            expected_revision_id: revisionId,
            expected_item_version: 1,
            patch: { body: "A concurrent body edit that must not slip into a ready manifest." },
          }),
        }).then(async (response) => ({
          operation: "edit",
          status: response.status,
          body: await response.json(),
        }));

        return Promise.all([validate, edit]);
      },
      {
        draftId: changesetId,
        regionId: home.id,
        revisionId: home.revision_id,
      },
    );
    const statuses = outcomes.map((outcome) => outcome.status).sort();
    expect([[200, 200], [200, 409]]).toContainEqual(statuses);

    const state = await admin
      .from("changesets")
      .select("status, draft_version, validation_result")
      .eq("id", changesetId)
      .single();
    const item = await admin
      .from("changeset_items")
      .select("item_version")
      .eq("changeset_id", changesetId)
      .single();

    const editOutcome = outcomes.find(
      (outcome) => outcome.operation === "edit",
    )!;
    if (state.data?.status === "ready") {
      expect(item.data?.item_version).toBe(
        editOutcome.status === 200 ? 2 : 1,
      );
      expect(state.data?.draft_version).toBe(
        editOutcome.status === 200 ? 3 : 2,
      );
      expect(state.data.validation_result).toMatchObject({ valid: true });
    } else {
      expect(state.data?.status).toBe("draft");
      expect(item.data?.item_version).toBe(2);
      expect(state.data?.draft_version).toBe(2);
      expect(state.data?.validation_result).toBeNull();
    }
  } finally {
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});

test("a ready draft demotes and can be explicitly rebased after live content changes", async ({
  page,
}) => {
  await installTools(page);
  await login(page);

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
  );
  let changesetId: string | undefined;
  let regionId: string | undefined;
  let originalRevisionId: string | undefined;

  try {
    const closing = await getRegion(page, "home", "home.closing");
    regionId = closing.id;
    originalRevisionId = closing.revision_id;
    const created = (await callTool(page, "create_changeset", {
      title: "Ready rebase fixture",
      summary: "Prove a ready draft can recover from a later live revision.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;

    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: closing.id,
      expected_revision_id: closing.revision_id,
      patch: {
        eyebrow: "A staged eyebrow that must survive rebasing",
        heading: "A draft heading awaiting publication",
      },
    });
    const ready = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as { status: string };
    expect(ready.status).toBe("ready");

    const current = await admin
      .from("content_revisions")
      .select("data, revision_number")
      .eq("id", closing.revision_id)
      .single();
    if (current.error || !current.data) throw current.error;
    const latestRevision = await admin
      .from("content_revisions")
      .select("revision_number")
      .eq("region_id", closing.id)
      .order("revision_number", { ascending: false })
      .limit(1)
      .single();
    if (latestRevision.error || !latestRevision.data) {
      throw latestRevision.error;
    }
    const concurrentRevisionId = crypto.randomUUID();
    const concurrentBody =
      "A concurrent live revision that the rebased draft must preserve.";
    const inserted = await admin.from("content_revisions").insert({
      id: concurrentRevisionId,
      region_id: closing.id,
      revision_number: latestRevision.data.revision_number + 1,
      data: {
        ...(current.data.data as Record<string, unknown>),
        body: concurrentBody,
      },
      change_note: "Concurrent live fixture",
    });
    if (inserted.error) throw inserted.error;
    const advanced = await admin
      .from("content_regions")
      .update({ current_revision_id: concurrentRevisionId })
      .eq("id", closing.id);
    if (advanced.error) throw advanced.error;

    const stalePreview = await page.evaluate(async (draftId) => {
      const response = await fetch("/api/webmcp/create-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changeset_id: draftId }),
      });
      return { status: response.status, body: await response.json() };
    }, changesetId);
    expect(stalePreview).toMatchObject({
      status: 409,
      body: { error: { code: "REVISION_CONFLICT" } },
    });

    const stale = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as {
      status: string;
      validation: {
        valid: boolean;
        issues: Array<{
          code: string;
          regions: string[];
          item_version?: number;
        }>;
      };
    };
    expect(stale.status).toBe("draft");
    expect(stale.validation.valid).toBe(false);
    expect(stale.validation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "REVISION_CONFLICT",
          regions: ["home.closing"],
          item_version: 1,
        }),
      ]),
    );

    const rebased = (await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: closing.id,
      expected_revision_id: concurrentRevisionId,
      expected_item_version: 1,
      patch: { heading: "A rebased draft heading" },
    })) as {
      region: {
        rebased: boolean;
        item_version: number;
        preserved_draft_fields: string[];
        preserved_live_fields: string[];
      };
    };
    expect(rebased.region).toMatchObject({
      rebased: true,
      item_version: 2,
      preserved_draft_fields: expect.arrayContaining(["eyebrow"]),
      preserved_live_fields: expect.arrayContaining(["body"]),
    });

    const item = await admin
      .from("changeset_items")
      .select("base_revision_id, proposed_data")
      .eq("changeset_id", changesetId)
      .eq("region_id", closing.id)
      .single();
    expect(item.data?.base_revision_id).toBe(concurrentRevisionId);
    expect(item.data?.proposed_data).toMatchObject({
      eyebrow: "A staged eyebrow that must survive rebasing",
      heading: "A rebased draft heading",
      body: concurrentBody,
    });
  } finally {
    if (regionId && originalRevisionId) {
      await admin
        .from("content_regions")
        .update({ current_revision_id: originalRevisionId })
        .eq("id", regionId);
    }
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});

test("catches stale cross-page policy then renders an exact private preview", async ({
  page,
}) => {
  await installTools(page);
  await login(page);

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    },
  );
  let changesetId: string | undefined;

  try {
    const [home, monthly, faq] = await Promise.all([
      getRegion(page, "home", "home.hero.copy"),
      getRegion(page, "pricing", "pricing.monthly"),
      getRegion(page, "faq", "faq.monthly-billing"),
    ]);
    const created = (await callTool(page, "create_changeset", {
      title: "Seven-day trial launch",
      summary:
        "Change only new-monthly trial language; preserve annual rollout and existing-customer terms.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;

    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: home.id,
      expected_revision_id: home.revision_id,
      patch: {
        trialLine: "New monthly workspaces explore everything free for 7 days.",
        claims: [
          { key: "trial_days", audience: "new_monthly", value: 7 },
        ],
      },
    });
    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: monthly.id,
      expected_revision_id: monthly.revision_id,
      patch: {
        trialLine: "No charge for 7 days. Billing begins when the trial ends.",
        claims: [
          { key: "trial_days", audience: "new_monthly", value: 7 },
        ],
      },
    });

    const invalid = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as {
      status: string;
      validation: {
        valid: boolean;
        issues: Array<{ code: string; regions: string[] }>;
      };
    };
    expect(JSON.stringify(invalid).length).toBeLessThan(1500);
    expect(invalid.status).toBe("draft");
    expect(invalid.validation.valid).toBe(false);
    expect(invalid.validation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "CLAIM_MISMATCH",
          regions: expect.arrayContaining([
            "home.hero.copy",
            "pricing.monthly",
            "faq.monthly-billing",
          ]),
        }),
        expect.objectContaining({
          code: "CLAIM_TEXT_MISMATCH",
          regions: ["pricing.monthly"],
        }),
      ]),
    );

    const earlyPreview = await page.evaluate(async (draftId) => {
      const response = await fetch("/api/webmcp/create-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changeset_id: draftId }),
      });
      return { status: response.status, body: await response.json() };
    }, changesetId);
    expect(earlyPreview).toMatchObject({
      status: 409,
      body: { error: { code: "INVALID_STATE" } },
    });

    const pricingCorrection = (await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: monthly.id,
      expected_revision_id: monthly.revision_id,
      expected_item_version: 1,
      patch: {
        cta: { label: "Start 7-day trial", href: "/login" },
      },
    })) as { region: { item_version: number } };
    expect(pricingCorrection.region.item_version).toBe(2);

    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: faq.id,
      expected_revision_id: faq.revision_id,
      patch: {
        answer:
          "Add a card when you create the workspace, but nothing is charged during the trial. Billing starts on day 8 unless you cancel before then.",
        claims: [
          { key: "trial_days", audience: "new_monthly", value: 7 },
        ],
      },
    });

    const valid = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as {
      status: string;
      validation: {
        valid: boolean;
        manifest_hash: string;
        changed_region_count: number;
        issues: unknown[];
      };
    };
    expect(JSON.stringify(valid).length).toBeLessThan(1500);
    expect(valid).toMatchObject({
      status: "ready",
      validation: {
        valid: true,
        changed_region_count: 3,
        issues: [],
      },
    });
    expect(valid.validation.manifest_hash).toMatch(/^[a-f0-9]{64}$/);

    const status = (await callTool(page, "get_changeset_status", {
      changeset_id: changesetId,
    })) as {
      changeset: {
        status: string;
        changed_regions: Array<{ key: string; item_version: number }>;
        validation: { valid: boolean; manifest_hash: string };
        review_url: string;
      };
    };
    expect(JSON.stringify(status).length).toBeLessThan(1500);
    expect(status.changeset).toMatchObject({
      status: "ready",
      validation: {
        valid: true,
        manifest_hash: valid.validation.manifest_hash,
      },
      review_url: `/preview/${changesetId}`,
    });
    expect(status.changeset.changed_regions.map((region) => region.key)).toEqual(
      ["faq.monthly-billing", "home.hero.copy", "pricing.monthly"],
    );

    const preview = (await callTool(page, "create_preview", {
      changeset_id: changesetId,
    })) as {
      preview_url: string;
      manifest_hash: string;
      changed_region_count: number;
    };
    expect(JSON.stringify(preview).length).toBeLessThan(1500);
    expect(preview).toMatchObject({
      preview_url: `/preview/${changesetId}`,
      manifest_hash: valid.validation.manifest_hash,
      changed_region_count: 3,
    });

    await page.goto("/");
    await expect(page.getByText("two full weeks")).toBeVisible();
    await page.goto("/pricing");
    await expect(page.getByText("No charge for 14 days.")).toBeVisible();
    await page.goto(preview.preview_url);

    await expect(page.getByTestId("author-tool-status")).toContainText(
      "12 author tools active",
    );
    const statusFromPreview = (await callTool(page, "get_changeset_status", {
      changeset_id: changesetId,
    })) as { changeset: { status: string; review_url: string } };
    expect(statusFromPreview.changeset).toMatchObject({
      status: "ready",
      review_url: preview.preview_url,
    });
    await expect(page.getByRole("heading", { name: "Seven-day trial launch" })).toBeVisible();
    await expect(page.getByText("Validated draft")).toBeVisible();
    await expect(page.getByText("two full weeks", { exact: false })).toBeVisible();
    await expect(page.getByText("explore everything free for 7 days", { exact: false })).toBeVisible();

    const homeFrame = page.frameLocator(
      'iframe[title="Home desktop exact preview"]',
    );
    await expect(homeFrame.getByText("explore everything free for 7 days")).toBeVisible();

    await page.getByRole("button", { name: "Mobile" }).click();
    const mobileFrame = page.locator('iframe[title="Home mobile exact preview"]');
    await expect(mobileFrame).toBeVisible();
    expect((await mobileFrame.boundingBox())?.width).toBeLessThanOrEqual(390);

    await page.getByRole("tab", { name: "Pricing" }).click();
    await page.getByRole("button", { name: "Desktop" }).click();
    const pricingFrame = page.frameLocator(
      'iframe[title="Pricing desktop exact preview"]',
    );
    await expect(pricingFrame.getByText("No charge for 7 days.")).toBeVisible();
    await expect(pricingFrame.getByText("guided 30-day rollout")).toBeVisible();

    await page.getByRole("tab", { name: "FAQ" }).click();
    const faqFrame = page.frameLocator(
      'iframe[title="FAQ desktop exact preview"]',
    );
    await faqFrame
      .getByText("When will a new monthly workspace be charged?")
      .click();
    await expect(faqFrame.getByText("Billing starts on day 8")).toBeVisible();
    await faqFrame
      .getByText("Do policy changes alter an existing workspace?")
      .click();
    await expect(
      faqFrame.getByText("Existing workspaces keep the trial"),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByText("Validated draft")).toBeVisible();

    const blockedEdit = await page.evaluate(
      async ({ draftId, regionId, revisionId }) => {
        const response = await fetch("/api/webmcp/edit-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            changeset_id: draftId,
            region_id: regionId,
            expected_revision_id: revisionId,
            patch: { trialLine: "Ready drafts are locked" },
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      {
        draftId: changesetId,
        regionId: home.id,
        revisionId: home.revision_id,
      },
    );
    expect(blockedEdit).toMatchObject({
      status: 409,
      body: { error: { code: "INVALID_STATE" } },
    });
  } finally {
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});
