import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

import type { Database } from "@/types/database";

const authorEmail = process.env.DEMO_AUTHOR_EMAIL!;
const authorPassword = process.env.DEMO_AUTHOR_PASSWORD!;

type Tool = {
  execute: (input: Record<string, unknown>, options?: object) => Promise<unknown>;
};

function adminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

async function installTools(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, unknown>();
    Object.defineProperty(window, "__imageTools", { value: tools });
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
        window as typeof window & { __imageTools: Map<string, Tool> }
      ).__imageTools.get(toolName);
      if (!tool) throw new Error(`Missing tool ${toolName}`);
      return tool.execute(toolInput, {});
    },
    { name, input },
  );
}

async function getImageRegion(page: Page) {
  const result = (await callTool(page, "list_editable_regions", {
    page: "home",
  })) as {
    regions: Array<{
      id: string;
      key: string;
      revision_id: string;
      edit_with: string;
    }>;
  };
  const image = result.regions.find((region) => region.key === "home.hero.image");
  if (!image) throw new Error("Hero image region is missing");
  return image;
}

async function portraitPng() {
  return sharp({
    create: {
      width: 1200,
      height: 1600,
      channels: 3,
      background: "#7657ff",
    },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600"><circle cx="600" cy="520" r="330" fill="#6ee7b7"/><rect x="180" y="900" width="840" height="360" rx="90" fill="#102119"/></svg>',
        ),
      },
    ])
    .withMetadata({ orientation: 1 })
    .png()
    .toBuffer();
}

async function emergencyRestoreBase(changesetId: string) {
  const admin = adminClient();
  const item = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id")
    .eq("changeset_id", changesetId)
    .maybeSingle();
  if (item.data) {
    await admin
      .from("content_regions")
      .update({ current_revision_id: item.data.base_revision_id })
      .eq("id", item.data.region_id);
  }
}

test("private image handoff warns, stages, previews, publishes, and restores", async ({
  page,
  browser,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const file = await portraitPng();
  const altText = "Abstract violet launch artwork with a green signal orb";
  let sourceChangesetId: string | undefined;
  let restored = false;

  try {
    const image = await getImageRegion(page);
    expect(image.edit_with).toBe("image_replacement");
    const inspected = (await callTool(page, "inspect_image_slot", {
      region_id: image.id,
    })) as {
      slot: {
        current: { width: number; height: number; mime: string };
        recommendation: { aspectRatio: string; preferredMime: string };
      };
    };
    expect(inspected.slot).toMatchObject({
      current: { width: 1600, height: 900, mime: "image/webp" },
      recommendation: { aspectRatio: "16:9", preferredMime: "image/webp" },
    });

    const created = (await callTool(page, "create_changeset", {
      title: `Hero image launch ${crypto.randomUUID().slice(0, 8)}`,
      summary: "Replace only the homepage hero image after explicit crop review.",
    })) as { changeset: { id: string } };
    sourceChangesetId = created.changeset.id;
    const prepared = (await callTool(page, "prepare_image_upload", {
      changeset_id: sourceChangesetId,
      region_id: image.id,
      alt_text: altText,
    })) as { upload_intent_id: string; upload_url: string };

    await page.goto(prepared.upload_url);
    await expect(page.getByText(altText)).toBeVisible();
    await page.getByTestId("image-file-input").setInputFiles({
      name: "portrait-launch.png",
      mimeType: "image/png",
      buffer: file,
    });
    await expect(
      page.getByText("Candidate processed privately.", { exact: false }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByText("Center crop removes approximately", { exact: false }),
    ).toBeVisible();

    const proposalQuery = await admin
      .from("image_proposals")
      .select("id, candidate_asset_id, status")
      .eq("upload_intent_id", prepared.upload_intent_id)
      .single();
    if (proposalQuery.error || !proposalQuery.data) throw proposalQuery.error;
    const proposalId = proposalQuery.data.id;
    const candidateAssetId = proposalQuery.data.candidate_asset_id;

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Candidate ready for a decision." }),
    ).toBeVisible();
    await expect(page.getByTestId("image-proposal-id")).toHaveText(proposalId);
    await expect(page.getByTestId("author-tool-status")).toContainText(
      "12 author tools active",
    );

    const analysis = (await callTool(page, "analyze_image_candidate", {
      proposal_id: proposalId,
    })) as {
      proposal: {
        requires_confirmation: boolean;
        warnings: Array<{ code: string; severity: string; message: string }>;
        recommended_transform: { crop_fraction: number; mime: string };
        current: { width: number; height: number; mime: string };
        candidate: { width: number; height: number; mime: string };
      };
    };
    expect(JSON.stringify(analysis).length).toBeLessThan(1500);
    expect(analysis.proposal.requires_confirmation).toBe(true);
    expect(analysis.proposal.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "ASPECT_CROP", severity: "warning" }),
        expect.objectContaining({ code: "LOW_RESOLUTION", severity: "warning" }),
        expect.objectContaining({ code: "FORMAT_CONVERSION", severity: "info" }),
      ]),
    );
    expect(analysis.proposal.recommended_transform.crop_fraction).toBeGreaterThan(
      0.5,
    );
    expect(analysis.proposal.current).toMatchObject({
      width: 1600,
      height: 900,
      mime: "image/webp",
    });
    expect(analysis.proposal.candidate).toMatchObject({
      width: 1600,
      height: 900,
      mime: "image/webp",
    });

    const proceeded = (await callTool(page, "resolve_image_proposal", {
      proposal_id: proposalId,
      decision: "proceed",
    })) as { status: string; staged: boolean };
    expect(proceeded).toMatchObject({ status: "accepted", staged: true });
    await expect(
      page.getByRole("heading", { name: "Image staged in the draft." }),
    ).toBeVisible();

    const validation = (await callTool(page, "validate_changeset", {
      changeset_id: sourceChangesetId,
    })) as { status: string };
    expect(validation.status).toBe("ready");
    await expect(
      page.getByRole("link", { name: "Review validated draft" }),
    ).toHaveAttribute("href", `/preview/${sourceChangesetId}`);
    const preview = (await callTool(page, "create_preview", {
      changeset_id: sourceChangesetId,
    })) as { preview_url: string };

    await page.goto("/");
    await expect(page.getByRole("img", { name: altText })).toHaveCount(0);
    await page.goto(preview.preview_url);
    const frame = page.frameLocator(
      'iframe[title="Home desktop exact preview"]',
    );
    const previewImage = frame.getByRole("img", { name: altText });
    await expect(previewImage).toBeVisible();
    await expect
      .poll(() =>
        previewImage.evaluate(
          (image) => (image as HTMLImageElement).naturalWidth,
        ),
      )
      .toBeGreaterThan(0);
    const draftAsset = await page.request.get(`/api/assets/${candidateAssetId}`);
    expect(draftAsset.status()).toBe(200);
    expect(draftAsset.headers()["cache-control"]).toContain("private");

    await page.getByRole("button", { name: "Approve & publish" }).click();
    await expect(page.getByText("Published receipt")).toBeVisible();
    const publishedAsset = await admin
      .from("assets")
      .select("lifecycle")
      .eq("id", candidateAssetId)
      .single();
    expect(publishedAsset.data?.lifecycle).toBe("published");

    await page.goto("/");
    await expect(page.getByRole("img", { name: altText })).toBeVisible();
    const anonymousContext = await browser.newContext();
    const anonymousAsset = await anonymousContext.request.get(
      `/api/assets/${candidateAssetId}`,
    );
    expect(anonymousAsset.status()).toBe(200);
    expect(anonymousAsset.headers()["content-type"]).toContain("image/webp");
    expect(anonymousAsset.headers()["cache-control"]).toContain("immutable");
    await anonymousContext.close();

    await page.goto("/author");
    const sourceCard = page
      .getByRole("article")
      .filter({ has: page.locator(`a[href="/preview/${sourceChangesetId}"]`) });
    await sourceCard.getByRole("button", { name: "Prepare restore draft" }).click();
    await expect(page).toHaveURL(/\/preview\/[0-9a-f-]+$/);
    await page.getByRole("button", { name: "Approve & publish" }).click();
    await expect(page.getByText("Published receipt")).toBeVisible();
    await page.goto("/");
    await expect(
      page.getByRole("img", {
        name: "A calm PagePatch workspace organizing research signals into a launch plan",
      }),
    ).toBeVisible();
    restored = true;
  } finally {
    if (sourceChangesetId && !restored) {
      await emergencyRestoreBase(sourceChangesetId);
    }
  }
});

test("expired intents remove retained raw objects on completion and later preparation", async ({
  page,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const file = await portraitPng();
  const image = await getImageRegion(page);
  const created = (await callTool(page, "create_changeset", {
    title: `Expired upload ${crypto.randomUUID().slice(0, 8)}`,
    summary: "Expired raw-object cleanup fixture.",
  })) as { changeset: { id: string } };

  const authorizationRace = (await callTool(page, "prepare_image_upload", {
    changeset_id: created.changeset.id,
    region_id: image.id,
    alt_text: "Authorization race candidate",
  })) as { upload_intent_id: string };
  const authorizationOutcomes = await page.evaluate(async (intentId) => {
    const authorize = () =>
      fetch(`/api/assets/upload-intents/${intentId}/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "race.png",
          mime: "image/png",
          bytes: 128,
        }),
      }).then(async (response) => ({
        status: response.status,
        body: await response.json(),
      }));
    return Promise.all([authorize(), authorize()]);
  }, authorizationRace.upload_intent_id);
  expect(authorizationOutcomes.map((outcome) => outcome.status).sort()).toEqual([
    200,
    409,
  ]);
  await admin
    .from("upload_intents")
    .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("id", authorizationRace.upload_intent_id);

  async function expiredIntent(label: string) {
    const prepared = (await callTool(page, "prepare_image_upload", {
      changeset_id: created.changeset.id,
      region_id: image.id,
      alt_text: label,
    })) as { upload_intent_id: string };
    const intent = await admin
      .from("upload_intents")
      .select("object_path")
      .eq("id", prepared.upload_intent_id)
      .single();
    if (!intent.data) throw intent.error;
    const upload = await admin.storage
      .from("pagepatch-assets")
      .upload(intent.data.object_path, file, {
        contentType: "image/png",
        upsert: false,
      });
    if (upload.error) throw upload.error;
    await admin
      .from("upload_intents")
      .update({
        declared_filename: "expired.png",
        declared_mime: "image/png",
        declared_bytes: file.byteLength,
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      })
      .eq("id", prepared.upload_intent_id);
    return { id: prepared.upload_intent_id, path: intent.data.object_path };
  }

  const onComplete = await expiredIntent("Expired completion candidate");
  const completion = await page.evaluate(async (intentId) => {
    const response = await fetch(
      `/api/assets/upload-intents/${intentId}/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    return { status: response.status, body: await response.json() };
  }, onComplete.id);
  expect(completion).toMatchObject({
    status: 409,
    body: { error: { code: "INVALID_STATE" } },
  });
  const completedIntent = await admin
    .from("upload_intents")
    .select("status")
    .eq("id", onComplete.id)
    .single();
  expect(completedIntent.data?.status).toBe("expired");
  expect(
    (await admin.storage.from("pagepatch-assets").download(onComplete.path)).error,
  ).not.toBeNull();

  const opportunistic = await expiredIntent("Opportunistic cleanup candidate");
  await callTool(page, "prepare_image_upload", {
    changeset_id: created.changeset.id,
    region_id: image.id,
    alt_text: "Trigger cleanup",
  });
  const opportunisticIntent = await admin
    .from("upload_intents")
    .select("status")
    .eq("id", opportunistic.id)
    .single();
  expect(opportunisticIntent.data?.status).toBe("expired");
  expect(
    (await admin.storage.from("pagepatch-assets").download(opportunistic.path))
      .error,
  ).not.toBeNull();
});

test("spoofed image MIME fails closed and removes raw bytes", async ({ page }) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const image = await getImageRegion(page);
  const created = (await callTool(page, "create_changeset", {
    title: `Spoofed image ${crypto.randomUUID().slice(0, 8)}`,
    summary: "Magic-byte verification fixture.",
  })) as { changeset: { id: string } };
  const prepared = (await callTool(page, "prepare_image_upload", {
    changeset_id: created.changeset.id,
    region_id: image.id,
    alt_text: "Spoofed candidate",
  })) as { upload_intent_id: string; upload_url: string };

  await page.goto(prepared.upload_url);
  await page.getByTestId("image-file-input").setInputFiles({
    name: "spoofed.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100"/></svg>',
    ),
  });
  await expect(
    page.getByText("Only JPEG, PNG, and WebP", { exact: false }),
  ).toBeVisible({ timeout: 30_000 });

  const intent = await admin
    .from("upload_intents")
    .select("status, error_code, object_path")
    .eq("id", prepared.upload_intent_id)
    .single();
  expect(intent.data).toMatchObject({
    status: "failed",
    error_code: "INVALID_INPUT",
  });
  const raw = await admin.storage
    .from("pagepatch-assets")
    .download(intent.data!.object_path);
  expect(raw.error).not.toBeNull();
  const proposals = await admin
    .from("image_proposals")
    .select("id")
    .eq("upload_intent_id", prepared.upload_intent_id);
  expect(proposals.data).toEqual([]);
});

test("rejecting a changeset cleans an unresolved pending image proposal", async ({
  page,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const file = await portraitPng();
  const image = await getImageRegion(page);
  const created = (await callTool(page, "create_changeset", {
    title: `Rejected pending image ${crypto.randomUUID().slice(0, 8)}`,
    summary: "Pending candidate cleanup fixture.",
  })) as { changeset: { id: string } };
  const prepared = (await callTool(page, "prepare_image_upload", {
    changeset_id: created.changeset.id,
    region_id: image.id,
    alt_text: "Pending proposal rejected with its changeset",
  })) as { upload_intent_id: string; upload_url: string };

  await page.goto(prepared.upload_url);
  await page.getByTestId("image-file-input").setInputFiles({
    name: "pending-reject.png",
    mimeType: "image/png",
    buffer: file,
  });
  await expect(
    page.getByText("Candidate processed privately.", { exact: false }),
  ).toBeVisible({ timeout: 30_000 });
  const proposal = await admin
    .from("image_proposals")
    .select("id, candidate_asset_id")
    .eq("upload_intent_id", prepared.upload_intent_id)
    .single();
  if (!proposal.data) throw proposal.error;

  const rejected = await page.evaluate(async (changesetId) => {
    const response = await fetch(`/api/changesets/${changesetId}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expected_draft_version: 0 }),
    });
    return { status: response.status, body: await response.json() };
  }, created.changeset.id);
  expect(rejected).toMatchObject({ status: 200, body: { status: "rejected" } });

  const proposalAfter = await admin
    .from("image_proposals")
    .select("status")
    .eq("id", proposal.data.id)
    .single();
  const assetAfter = await admin
    .from("assets")
    .select("lifecycle, objects_deleted_at, storage_path")
    .eq("id", proposal.data.candidate_asset_id)
    .single();
  expect(proposalAfter.data?.status).toBe("cancelled");
  expect(assetAfter.data).toMatchObject({
    lifecycle: "orphaned",
    objects_deleted_at: expect.any(String),
  });
  expect(
    (
      await admin.storage
        .from("pagepatch-assets")
        .download(assetAfter.data!.storage_path)
    ).error,
  ).not.toBeNull();
});

test("cancel keeps an image out of the draft and marks it orphaned", async ({
  page,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const file = await portraitPng();
  const image = await getImageRegion(page);
  const created = (await callTool(page, "create_changeset", {
    title: `Cancelled image ${crypto.randomUUID().slice(0, 8)}`,
    summary: "Cancellation must not stage image content.",
  })) as { changeset: { id: string } };
  const prepared = (await callTool(page, "prepare_image_upload", {
    changeset_id: created.changeset.id,
    region_id: image.id,
    alt_text: "Cancelled image candidate",
  })) as { upload_intent_id: string; upload_url: string };

  await page.goto(prepared.upload_url);
  await page.getByTestId("image-file-input").setInputFiles({
    name: "cancelled.png",
    mimeType: "image/png",
    buffer: file,
  });
  await expect(
    page.getByText("Candidate processed privately.", { exact: false }),
  ).toBeVisible({ timeout: 30_000 });
  const proposal = await admin
    .from("image_proposals")
    .select("id, candidate_asset_id")
    .eq("upload_intent_id", prepared.upload_intent_id)
    .single();
  if (!proposal.data) throw proposal.error;

  const cancelled = await callTool(page, "resolve_image_proposal", {
    proposal_id: proposal.data.id,
    decision: "cancel",
  });
  expect(cancelled).toMatchObject({ status: "cancelled" });
  await expect(
    page.getByRole("heading", { name: "Image proposal cancelled." }),
  ).toBeVisible();
  const item = await admin
    .from("changeset_items")
    .select("id")
    .eq("changeset_id", created.changeset.id)
    .eq("region_id", image.id);
  const asset = await admin
    .from("assets")
    .select("lifecycle, objects_deleted_at, storage_path")
    .eq("id", proposal.data.candidate_asset_id)
    .single();
  expect(item.data).toEqual([]);
  expect(asset.data).toMatchObject({
    lifecycle: "orphaned",
    objects_deleted_at: expect.any(String),
  });
  const bytes = await admin.storage
    .from("pagepatch-assets")
    .download(asset.data!.storage_path);
  expect(bytes.error).not.toBeNull();
});
