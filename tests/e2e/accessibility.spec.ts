import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import type { Database, Json } from "@/types/database";

async function expectNoSeriousAccessibilityViolations(page: Page) {
  const result = await new AxeBuilder({ page })
    .exclude("nextjs-portal")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const violations = result.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );

  expect(
    violations,
    violations
      .map(
        (violation) =>
          `${violation.id}: ${violation.help} (${violation.nodes
            .map((node) => node.target.join(" "))
            .join(", ")})`,
      )
      .join("\n"),
  ).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.DEMO_AUTHOR_EMAIL!);
  await page.getByLabel("Password").fill(process.env.DEMO_AUTHOR_PASSWORD!);
  await page.getByRole("button", { name: "Continue as author" }).click();
  await expect(page).toHaveURL("/author");
}

test("public and login routes have no serious WCAG A/AA violations", async ({
  page,
}) => {
  for (const path of ["/", "/pricing", "/faq", "/login"]) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(path);
    await expectNoSeriousAccessibilityViolations(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);
  }
});

test("authenticated author, upload, preview, and receipt states pass accessibility checks", async ({
  page,
}) => {
  await login(page);
  await expectNoSeriousAccessibilityViolations(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const createdIds: string[] = [];
  const createdAssetIds: string[] = [];
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
  const author = users.data.users.find(
    (user) => user.email === process.env.DEMO_AUTHOR_EMAIL,
  );
  if (!author) throw new Error("Seeded author is missing");
  const region = await admin
    .from("published_content")
    .select("region_id, revision_id, data")
    .eq("region_key", "home.hero.copy")
    .single();
  if (region.error || !region.data) throw region.error;

  try {
    const changeset = await admin
      .from("changesets")
      .insert({
        owner_id: author.id,
        title: "Accessibility preview fixture",
        summary: "Exact preview shell accessibility test.",
      })
      .select("id")
      .single();
    if (changeset.error || !changeset.data) throw changeset.error;
    createdIds.push(changeset.data.id);
    const proposedData = {
      ...(region.data.data as Record<string, unknown>),
      heading: "Accessible exact preview",
    } as Json;
    const item = await admin.from("changeset_items").insert({
      changeset_id: changeset.data.id,
      region_id: region.data.region_id!,
      base_revision_id: region.data.revision_id!,
      proposed_data: proposedData,
    });
    if (item.error) throw item.error;
    const validation = await page.evaluate(async (changesetId) => {
      const response = await fetch("/api/webmcp/validate-changeset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changeset_id: changesetId }),
      });
      return { status: response.status, body: await response.json() };
    }, changeset.data.id);
    expect(validation.status).toBe(200);

    await page.goto(`/preview/${changeset.data.id}`);
    await expect(page.getByText("Validated draft")).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 1280, height: 900 });

    for (const status of ["published", "rejected"] as const) {
      const now = new Date().toISOString();
      const receipt = await admin
        .from("changesets")
        .insert({
          owner_id: author.id,
          title: `${status} accessibility receipt`,
          summary: "Decision receipt accessibility fixture.",
          status,
          draft_version: 1,
          validation_result: validation.body.validation as Json,
          validated_at: now,
          published_at: status === "published" ? now : null,
          rejected_at: status === "rejected" ? now : null,
        })
        .select("id")
        .single();
      if (receipt.error || !receipt.data) throw receipt.error;
      createdIds.push(receipt.data.id);
      const receiptItem = await admin.from("changeset_items").insert({
        changeset_id: receipt.data.id,
        region_id: region.data.region_id!,
        base_revision_id: region.data.revision_id!,
        proposed_data: proposedData,
      });
      if (receiptItem.error) throw receiptItem.error;

      await page.goto(`/preview/${receipt.data.id}`);
      await expect(
        page.getByText(
          status === "published" ? "Published receipt" : "Rejected receipt",
        ),
      ).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await expectNoHorizontalOverflow(page);
      await page.setViewportSize({ width: 1280, height: 900 });
    }

    const imageRegion = await admin
      .from("content_regions")
      .select("id, current_revision_id")
      .eq("region_key", "home.hero.image")
      .single();
    if (imageRegion.error || !imageRegion.data) throw imageRegion.error;
    const uploadChangeset = await admin
      .from("changesets")
      .insert({ owner_id: author.id, title: "Accessible upload fixture" })
      .select("id")
      .single();
    if (uploadChangeset.error || !uploadChangeset.data) {
      throw uploadChangeset.error;
    }
    createdIds.push(uploadChangeset.data.id);
    const intentId = crypto.randomUUID();
    const intent = await admin.from("upload_intents").insert({
      id: intentId,
      owner_id: author.id,
      changeset_id: uploadChangeset.data.id,
      region_id: imageRegion.data.id,
      alt_text: "Accessible upload alternative text",
      object_path: `${author.id}/raw/${intentId}/source`,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
    if (intent.error) throw intent.error;

    await page.goto(`/author/upload/${intentId}`);
    await expect(page.getByText("Paste or drop the image")).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 1280, height: 900 });

    const candidateAssetId = crypto.randomUUID();
    createdAssetIds.push(candidateAssetId);
    const candidate = await admin.from("assets").insert({
      id: candidateAssetId,
      owner_id: author.id,
      storage_path: `${author.id}/test/${candidateAssetId}/1600x900.webp`,
      delivery_path: `/api/assets/${candidateAssetId}`,
      mime: "image/webp",
      width: 1600,
      height: 900,
      bytes: 100,
      sha256: "a".repeat(64),
      renditions: [],
      lifecycle: "draft",
    });
    if (candidate.error) throw candidate.error;
    const processedIntent = await admin
      .from("upload_intents")
      .update({ status: "processed", completed_at: new Date().toISOString() })
      .eq("id", intentId);
    if (processedIntent.error) throw processedIntent.error;
    const proposalId = crypto.randomUUID();
    const proposal = await admin.from("image_proposals").insert({
      id: proposalId,
      upload_intent_id: intentId,
      owner_id: author.id,
      changeset_id: uploadChangeset.data.id,
      region_id: imageRegion.data.id,
      base_revision_id: imageRegion.data.current_revision_id,
      candidate_asset_id: candidateAssetId,
      alt_text: "Accessible upload alternative text",
      source_metadata: {},
      transform: {},
      warnings: [],
    });
    if (proposal.error) throw proposal.error;

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Candidate ready for a decision." }),
    ).toBeVisible();
    await expect(page.getByTestId("image-proposal-id")).toHaveText(proposalId);
    await expectNoSeriousAccessibilityViolations(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);
  } finally {
    if (createdIds.length > 0) {
      await admin.from("changesets").delete().in("id", createdIds);
    }
    if (createdAssetIds.length > 0) {
      await admin.from("assets").delete().in("id", createdAssetIds);
    }
  }
});
