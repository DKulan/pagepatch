import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import type { Database, Json } from "@/types/database";

const authorEmail = process.env.DEMO_AUTHOR_EMAIL!;
const authorPassword = process.env.DEMO_AUTHOR_PASSWORD!;
const visitorEmail = process.env.DEMO_VISITOR_EMAIL!;
const visitorPassword = process.env.DEMO_VISITOR_PASSWORD!;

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
    Object.defineProperty(window, "__publicationTools", { value: tools });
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
}

async function callTool(
  page: Page,
  name: string,
  input: Record<string, unknown>,
) {
  return page.evaluate(
    async ({ name: toolName, input: toolInput }) => {
      const tool = (
        window as typeof window & { __publicationTools: Map<string, Tool> }
      ).__publicationTools.get(toolName);
      if (!tool) throw new Error(`Missing tool ${toolName}`);
      return tool.execute(toolInput, {});
    },
    { name, input },
  );
}

async function region(page: Page, pageSlug: string, key: string) {
  const result = (await callTool(page, "list_editable_regions", {
    page: pageSlug,
  })) as {
    regions: Array<{ id: string; key: string; revision_id: string }>;
  };
  const found = result.regions.find((candidate) => candidate.key === key);
  if (!found) throw new Error(`Missing region ${key}`);
  return found;
}

async function createReadyPolicyChangeset(page: Page, title: string) {
  const [home, monthly, faq] = await Promise.all([
    region(page, "home", "home.hero.copy"),
    region(page, "pricing", "pricing.monthly"),
    region(page, "faq", "faq.monthly-billing"),
  ]);
  const created = (await callTool(page, "create_changeset", {
    title,
    summary:
      "Publish a seven-day trial only for new monthly customers; preserve annual and existing-customer terms.",
  })) as { changeset: { id: string } };
  const id = created.changeset.id;

  await callTool(page, "edit_content", {
    changeset_id: id,
    region_id: home.id,
    expected_revision_id: home.revision_id,
    patch: {
      trialLine: "New monthly workspaces explore everything free for 7 days.",
      claims: [{ key: "trial_days", audience: "new_monthly", value: 7 }],
    },
  });
  await callTool(page, "edit_content", {
    changeset_id: id,
    region_id: monthly.id,
    expected_revision_id: monthly.revision_id,
    patch: {
      trialLine: "No charge for 7 days. Billing begins when the trial ends.",
      cta: { label: "Start 7-day trial", href: "/login" },
      claims: [{ key: "trial_days", audience: "new_monthly", value: 7 }],
    },
  });
  await callTool(page, "edit_content", {
    changeset_id: id,
    region_id: faq.id,
    expected_revision_id: faq.revision_id,
    patch: {
      answer:
        "Add a card when you create the workspace, but nothing is charged during the trial. Billing starts on day 8 unless you cancel before then.",
      claims: [{ key: "trial_days", audience: "new_monthly", value: 7 }],
    },
  });
  const validation = (await callTool(page, "validate_changeset", {
    changeset_id: id,
  })) as {
    status: string;
    changeset_version: number;
    validation: { manifest_hash: string };
  };
  expect(validation.status).toBe("ready");

  return { id, validation, regions: [home, monthly, faq] };
}

async function emergencyRestorePublishedBases(changesetId: string) {
  const admin = adminClient();
  const items = await admin
    .from("changeset_items")
    .select("region_id, base_revision_id")
    .eq("changeset_id", changesetId);
  for (const item of items.data ?? []) {
    await admin
      .from("content_regions")
      .update({ current_revision_id: item.base_revision_id })
      .eq("id", item.region_id);
  }
}

test("website approval publishes atomically and restore creates new history", async ({
  page,
  browser,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const title = `Seven-day publication ${crypto.randomUUID().slice(0, 8)}`;
  let sourceId: string | undefined;
  let restored = false;
  let visitorPromoted = false;

  try {
    const ready = await createReadyPolicyChangeset(page, title);
    sourceId = ready.id;
    const preview = (await callTool(page, "create_preview", {
      changeset_id: ready.id,
    })) as { preview_url: string };

    await page.goto(preview.preview_url);
    await expect(page.getByRole("button", { name: "Approve & publish" })).toBeVisible();
    await page.getByRole("button", { name: "Approve & publish" }).click();
    await expect(page.getByText("Published receipt")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Published atomically" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve & publish" })).toHaveCount(0);

    const published = await admin
      .from("changesets")
      .select("status")
      .eq("id", ready.id)
      .single();
    const publishedItems = await admin
      .from("changeset_items")
      .select("region_id, published_revision_id")
      .eq("changeset_id", ready.id);
    expect(published.data?.status).toBe("published");
    expect(publishedItems.data).toHaveLength(3);
    expect(
      publishedItems.data?.every((item) => item.published_revision_id !== null),
    ).toBe(true);
    for (const item of publishedItems.data ?? []) {
      const current = await admin
        .from("content_regions")
        .select("current_revision_id")
        .eq("id", item.region_id)
        .single();
      expect(current.data?.current_revision_id).toBe(item.published_revision_id);
    }

    await page.goto("/");
    await expect(page.getByText("free for 7 days")).toBeVisible();
    await page.goto("/pricing");
    await expect(page.getByText("No charge for 7 days.")).toBeVisible();
    await expect(page.getByText("guided 30-day rollout")).toBeVisible();
    await expect(page.getByText("Your current terms stay yours.")).toBeVisible();
    await page.goto("/faq");
    await page.getByText("When will a new monthly workspace be charged?").click();
    await expect(page.getByText("Billing starts on day 8")).toBeVisible();

    const duplicate = await page.evaluate(
      async ({ id, version, hash }) => {
        const response = await fetch(`/api/changesets/${id}/approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expected_draft_version: version,
            manifest_hash: hash,
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      {
        id: ready.id,
        version: ready.validation.changeset_version,
        hash: ready.validation.validation.manifest_hash,
      },
    );
    expect(duplicate).toMatchObject({
      status: 409,
      body: { error: { code: "INVALID_STATE" } },
    });

    const audit = await admin
      .from("audit_events")
      .select("id, event_type")
      .eq("changeset_id", ready.id)
      .eq("event_type", "changeset.published")
      .single();
    expect(audit.error).toBeNull();
    const auditUpdate = await admin
      .from("audit_events")
      .update({ event_type: "changeset.rejected" })
      .eq("id", audit.data!.id);
    const auditDelete = await admin
      .from("audit_events")
      .delete()
      .eq("id", audit.data!.id);
    expect(auditUpdate.error?.message).toContain("audit events are immutable");
    expect(auditDelete.error?.message).toContain("audit events are immutable");

    const users = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
    const visitor = users.data.users.find((user) => user.email === visitorEmail);
    if (!visitor) throw new Error("Seeded visitor is missing");
    const promoted = await admin
      .from("profiles")
      .update({ role: "author" })
      .eq("user_id", visitor.id);
    if (promoted.error) throw promoted.error;
    visitorPromoted = true;

    const otherContext = await browser.newContext();
    const otherAuthor = await otherContext.newPage();
    await otherAuthor.goto("/login");
    await otherAuthor.getByLabel("Email").fill(visitorEmail);
    await otherAuthor.getByLabel("Password").fill(visitorPassword);
    await otherAuthor
      .getByRole("button", { name: "Continue as author" })
      .click();
    await expect(otherAuthor).toHaveURL("/author");

    const guessedReceipt = await otherAuthor.goto(`/preview/${ready.id}`);
    expect(guessedReceipt?.status()).toBe(404);
    const crossOwnerDecisions = await otherAuthor.evaluate(
      async ({ id, version, hash }) =>
        Promise.all(
          ["approve", "reject", "restore"].map(async (decision) => {
            const response = await fetch(`/api/changesets/${id}/${decision}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                decision === "approve"
                  ? { expected_draft_version: version, manifest_hash: hash }
                  : decision === "reject"
                    ? { expected_draft_version: version }
                    : {},
              ),
            });
            return { status: response.status, body: await response.json() };
          }),
        ),
      {
        id: ready.id,
        version: ready.validation.changeset_version,
        hash: ready.validation.validation.manifest_hash,
      },
    );
    for (const attempt of crossOwnerDecisions) {
      expect(attempt).toMatchObject({
        status: 404,
        body: { error: { code: "NOT_FOUND" } },
      });
    }
    await otherContext.close();
    await admin
      .from("profiles")
      .update({ role: "visitor" })
      .eq("user_id", visitor.id);
    visitorPromoted = false;

    await page.goto("/author");
    const sourceCard = page
      .getByRole("article")
      .filter({ has: page.locator(`a[href="/preview/${ready.id}"]`) });
    await sourceCard.getByRole("button", { name: "Prepare restore draft" }).click();
    await expect(page).toHaveURL(/\/preview\/[0-9a-f-]+$/);
    const restoreId = page.url().split("/").at(-1)!;
    await expect(page.getByText("Validated draft")).toBeVisible();
    await page.getByRole("button", { name: "Approve & publish" }).click();
    await expect(page.getByText("Published receipt")).toBeVisible();

    await page.goto("/");
    await expect(page.getByText("two full weeks")).toBeVisible();
    await page.goto("/pricing");
    await expect(page.getByText("No charge for 14 days.")).toBeVisible();
    await page.goto("/faq");
    await page.getByText("When will a new monthly workspace be charged?").click();
    await expect(page.getByText("Billing starts on day 15")).toBeVisible();
    restored = true;

    const restore = await admin
      .from("changesets")
      .select("status, restores_changeset_id")
      .eq("id", restoreId)
      .single();
    expect(restore.data).toEqual({
      status: "published",
      restores_changeset_id: ready.id,
    });
    const restoreAudit = await admin
      .from("audit_events")
      .select("event_type")
      .eq("changeset_id", restoreId);
    expect(restoreAudit.data).toEqual(
      expect.arrayContaining([
        { event_type: "changeset.restore_created" },
        { event_type: "changeset.published" },
      ]),
    );
  } finally {
    if (visitorPromoted) {
      const users = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
      const visitor = users.data.users.find((user) => user.email === visitorEmail);
      if (visitor) {
        await admin
          .from("profiles")
          .update({ role: "visitor" })
          .eq("user_id", visitor.id);
      }
    }
    if (sourceId && !restored) await emergencyRestorePublishedBases(sourceId);
  }
});

test("website rejection creates a receipt without advancing live pointers", async ({
  page,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  let changesetId: string | undefined;

  const home = await region(page, "home", "home.hero.copy");
  const before = await admin
    .from("content_regions")
    .select("current_revision_id")
    .eq("id", home.id)
    .single();

  try {
    const created = (await callTool(page, "create_changeset", {
      title: `Rejected copy ${crypto.randomUUID().slice(0, 8)}`,
      summary: "A valid draft the author chooses not to publish.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;
    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: home.id,
      expected_revision_id: home.revision_id,
      patch: { heading: "A rejected draft heading" },
    });
    const validation = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as { changeset_version: number };
    const preview = (await callTool(page, "create_preview", {
      changeset_id: changesetId,
    })) as { preview_url: string };

    await page.goto(preview.preview_url);
    await page.getByRole("button", { name: "Reject draft" }).click();
    await expect(page.getByText("Rejected receipt")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Rejected without changing live content",
      }),
    ).toBeVisible();

    const after = await admin
      .from("content_regions")
      .select("current_revision_id")
      .eq("id", home.id)
      .single();
    const rejected = await admin
      .from("changesets")
      .select("status")
      .eq("id", changesetId)
      .single();
    expect(after.data).toEqual(before.data);
    expect(rejected.data?.status).toBe("rejected");

    const duplicateReject = await page.evaluate(
      async ({ id, version }) => {
        const response = await fetch(`/api/changesets/${id}/reject`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expected_draft_version: version }),
        });
        return { status: response.status, body: await response.json() };
      },
      { id: changesetId, version: validation.changeset_version },
    );
    expect(duplicateReject).toMatchObject({
      status: 409,
      body: { error: { code: "INVALID_STATE" } },
    });

    const event = await admin
      .from("audit_events")
      .select("event_type")
      .eq("changeset_id", changesetId)
      .single();
    expect(event.data?.event_type).toBe("changeset.rejected");
  } finally {
    // Rejected changesets intentionally remain as immutable audit receipts.
  }
});

test("overlapping publication transactions produce one winner and one conflict", async ({
  page,
}) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  const closing = await region(page, "home", "home.closing");
  const candidateIds: string[] = [];

  async function createCandidate(label: string) {
    const created = (await callTool(page, "create_changeset", {
      title: `${label} ${crypto.randomUUID().slice(0, 8)}`,
      summary: "Concurrent publication lock fixture.",
    })) as { changeset: { id: string } };
    candidateIds.push(created.changeset.id);
    await callTool(page, "edit_content", {
      changeset_id: created.changeset.id,
      region_id: closing.id,
      expected_revision_id: closing.revision_id,
      patch: { heading: `${label} heading` },
    });
    const validation = (await callTool(page, "validate_changeset", {
      changeset_id: created.changeset.id,
    })) as {
      changeset_version: number;
      validation: { manifest_hash: string };
    };
    return { id: created.changeset.id, validation };
  }

  try {
    const first = await createCandidate("Concurrent A");
    const second = await createCandidate("Concurrent B");
    const outcomes = await page.evaluate(
      async (candidates) =>
        Promise.all(
          candidates.map(async (candidate) => {
            const response = await fetch(
              `/api/changesets/${candidate.id}/approve`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  expected_draft_version:
                    candidate.validation.changeset_version,
                  manifest_hash: candidate.validation.validation.manifest_hash,
                }),
              },
            );
            return {
              id: candidate.id,
              status: response.status,
              body: await response.json(),
            };
          }),
        ),
      [first, second],
    );

    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([200, 409]);
    const winner = outcomes.find((outcome) => outcome.status === 200)!;
    const loser = outcomes.find((outcome) => outcome.status === 409)!;
    expect(loser.body).toMatchObject({
      error: { code: "REVISION_CONFLICT" },
    });

    const states = await admin
      .from("changesets")
      .select("id, status")
      .in("id", candidateIds);
    expect(states.data).toEqual(
      expect.arrayContaining([
        { id: winner.id, status: "published" },
        { id: loser.id, status: "ready" },
      ]),
    );
    const produced = await admin
      .from("changeset_items")
      .select("changeset_id, published_revision_id")
      .in("changeset_id", candidateIds);
    expect(
      produced.data?.filter((item) => item.published_revision_id !== null),
    ).toHaveLength(1);

    const revisionNumbers = await admin
      .from("content_revisions")
      .select("revision_number")
      .eq("region_id", closing.id);
    const numbers = revisionNumbers.data?.map((row) => row.revision_number) ?? [];
    expect(new Set(numbers).size).toBe(numbers.length);

    await admin
      .from("changesets")
      .delete()
      .eq("id", loser.id);
  } finally {
    await admin
      .from("content_regions")
      .update({ current_revision_id: closing.revision_id })
      .eq("id", closing.id);
  }
});

test("a stale base blocks the whole publication transaction", async ({ page }) => {
  await installTools(page);
  await login(page);
  const admin = adminClient();
  let changesetId: string | undefined;
  let closingOriginal: string | undefined;

  try {
    const [closing, metrics] = await Promise.all([
      region(page, "home", "home.closing"),
      region(page, "home", "home.metrics"),
    ]);
    closingOriginal = closing.revision_id;
    const metricsBefore = await admin
      .from("content_regions")
      .select("current_revision_id")
      .eq("id", metrics.id)
      .single();
    const created = (await callTool(page, "create_changeset", {
      title: "Atomic conflict fixture",
      summary: "One stale region must prevent every pointer advance.",
    })) as { changeset: { id: string } };
    changesetId = created.changeset.id;
    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: closing.id,
      expected_revision_id: closing.revision_id,
      patch: { heading: "Stale publication candidate" },
    });
    await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: metrics.id,
      expected_revision_id: metrics.revision_id,
      patch: {
        items: [
          { value: "39%", label: "less time lost to status hunting" },
          { value: "2.4×", label: "faster evidence-to-decision cycles" },
          { value: "1", label: "shared source of launch truth" },
        ],
      },
    });
    const validation = (await callTool(page, "validate_changeset", {
      changeset_id: changesetId,
    })) as {
      changeset_version: number;
      validation: { manifest_hash: string };
    };

    const currentClosing = await admin
      .from("content_revisions")
      .select("data, revision_number")
      .eq("id", closing.revision_id)
      .single();
    const latest = await admin
      .from("content_revisions")
      .select("revision_number")
      .eq("region_id", closing.id)
      .order("revision_number", { ascending: false })
      .limit(1)
      .single();
    const concurrentId = crypto.randomUUID();
    const insert = await admin.from("content_revisions").insert({
      id: concurrentId,
      region_id: closing.id,
      revision_number: latest.data!.revision_number + 1,
      data: currentClosing.data!.data as Json,
      change_note: "Atomic publication conflict fixture",
    });
    if (insert.error) throw insert.error;
    await admin
      .from("content_regions")
      .update({ current_revision_id: concurrentId })
      .eq("id", closing.id);

    const decision = await page.evaluate(
      async ({ id, version, hash }) => {
        const response = await fetch(`/api/changesets/${id}/approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expected_draft_version: version,
            manifest_hash: hash,
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      {
        id: changesetId,
        version: validation.changeset_version,
        hash: validation.validation.manifest_hash,
      },
    );
    expect(decision).toMatchObject({
      status: 409,
      body: { error: { code: "REVISION_CONFLICT" } },
    });

    const metricsAfter = await admin
      .from("content_regions")
      .select("current_revision_id")
      .eq("id", metrics.id)
      .single();
    const items = await admin
      .from("changeset_items")
      .select("published_revision_id")
      .eq("changeset_id", changesetId);
    expect(metricsAfter.data).toEqual(metricsBefore.data);
    expect(items.data?.every((item) => item.published_revision_id === null)).toBe(
      true,
    );
  } finally {
    if (closingOriginal) {
      const closing = await admin
        .from("content_regions")
        .select("id")
        .eq("region_key", "home.closing")
        .single();
      if (closing.data) {
        await admin
          .from("content_regions")
          .update({ current_revision_id: closingOriginal })
          .eq("id", closing.data.id);
      }
    }
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});
