import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import type { Database } from "@/types/database";

const authorEmail = process.env.DEMO_AUTHOR_EMAIL!;
const authorPassword = process.env.DEMO_AUTHOR_PASSWORD!;

async function installToolCapture(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, unknown>();
    Object.defineProperty(window, "__pagepatchDraftTools", {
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

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(authorEmail);
  await page.getByLabel("Password").fill(authorPassword);
  await page.getByRole("button", { name: "Continue as author" }).click();
  await expect(page).toHaveURL("/author");
  await expect(page.getByTestId("author-tool-status")).toContainText(
    "11 author tools active",
  );
}

async function callTool(
  page: Page,
  name: string,
  input: Record<string, unknown>,
) {
  return page.evaluate(
    async ({ toolName, toolInput }) => {
      const tools = (
        window as typeof window & {
          __pagepatchDraftTools: Map<
            string,
            {
              execute: (
                input: Record<string, unknown>,
                options?: { signal?: AbortSignal },
              ) => Promise<unknown>;
            }
          >;
        }
      ).__pagepatchDraftTools;
      const tool = tools.get(toolName);
      if (!tool) throw new Error(`Tool ${toolName} is not registered`);
      return tool.execute(toolInput, {});
    },
    { toolName: name, toolInput: input },
  );
}

test("stages a persistent structured edit while live content stays unchanged", async ({
  page,
}) => {
  await installToolCapture(page);
  await login(page);

  let changesetId: string | undefined;
  let toggledRegionId: string | undefined;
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

  try {
    const listed = (await callTool(page, "list_editable_regions", {
      page: "home",
    })) as {
      regions: Array<{
        id: string;
        key: string;
        revision_id: string;
        protected: boolean;
      }>;
    };
    expect(JSON.stringify(listed).length).toBeLessThan(1500);
    const hero = listed.regions.find((region) => region.key === "home.hero.copy");
    const metrics = listed.regions.find((region) => region.key === "home.metrics");
    expect(hero).toBeDefined();
    expect(metrics).toBeDefined();
    expect(hero?.protected).toBe(false);

    const constraints = (await callTool(page, "get_content_constraints", {
      region_id: hero!.id,
    })) as {
      region: {
        revision_id: string;
        current_value: { trialLine: string };
        constraints: { editableFields: string[] };
      };
    };
    expect(JSON.stringify(constraints).length).toBeLessThan(1500);
    expect(constraints.region.revision_id).toBe(hero!.revision_id);
    expect(constraints.region.current_value.trialLine).toContain("two full weeks");
    expect(constraints.region.constraints.editableFields).toContain("trialLine");

    const created = (await callTool(page, "create_changeset", {
      title: "Seven-day monthly trial",
      summary:
        "Update new-monthly trial language while preserving annual and existing-customer terms.",
    })) as { changeset: { id: string; status: string } };
    changesetId = created.changeset.id;
    expect(created.changeset.status).toBe("draft");

    const edited = (await callTool(page, "edit_content", {
      changeset_id: changesetId,
      region_id: hero!.id,
      expected_revision_id: hero!.revision_id,
      patch: {
        trialLine: "New monthly workspaces explore everything free for 7 days.",
        claims: [
          { key: "trial_days", audience: "new_monthly", value: 7 },
        ],
      },
    })) as {
      status: string;
      region: { changed_fields: string[]; item_version: number };
    };
    expect(edited).toMatchObject({ status: "draft" });
    expect(edited.region.changed_fields).toEqual(["claims", "trialLine"]);
    expect(edited.region.item_version).toBe(1);

    await page.goto("/");
    await expect(page.getByText("two full weeks")).toBeVisible();
    await expect(page.getByText("explore everything free for 7 days")).toHaveCount(0);

    await page.goto("/author");
    const draftCard = page
      .getByRole("article")
      .filter({ hasText: "Seven-day monthly trial" });
    await expect(draftCard).toBeVisible();
    await expect(draftCard.getByText("1 region", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Seven-day monthly trial")).toBeVisible();

    const { data: item, error } = await admin
      .from("changeset_items")
      .select("base_revision_id, proposed_data, item_version")
      .eq("changeset_id", changesetId)
      .single();
    expect(error).toBeNull();
    expect(item?.base_revision_id).toBe(hero!.revision_id);
    expect(item?.item_version).toBe(1);
    expect(item?.proposed_data).toMatchObject({
      trialLine: "New monthly workspaces explore everything free for 7 days.",
    });

    const conflict = await page.evaluate(
      async ({ draftId, regionId }) => {
        const response = await fetch("/api/webmcp/edit-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            changeset_id: draftId,
            region_id: regionId,
            expected_revision_id: "00000000-0000-4000-8000-000000000001",
            patch: { heading: "Stale edit" },
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      { draftId: changesetId, regionId: hero!.id },
    );
    expect(conflict).toMatchObject({
      status: 409,
      body: { error: { code: "REVISION_CONFLICT" } },
    });

    const pricing = (await callTool(page, "list_editable_regions", {
      page: "pricing",
    })) as {
      regions: Array<{
        id: string;
        key: string;
        revision_id: string;
        protected: boolean;
      }>;
    };
    const annual = pricing.regions.find(
      (region) => region.key === "pricing.annual",
    );
    expect(annual?.protected).toBe(true);

    const protectedEdit = await page.evaluate(
      async ({ draftId, regionId, revisionId }) => {
        const response = await fetch("/api/webmcp/edit-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            changeset_id: draftId,
            region_id: regionId,
            expected_revision_id: revisionId,
            patch: { trialLine: "Should never be staged" },
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      {
        draftId: changesetId,
        regionId: annual!.id,
        revisionId: annual!.revision_id,
      },
    );
    expect(protectedEdit).toMatchObject({
      status: 422,
      body: { error: { code: "PROTECTED_REGION" } },
    });

    toggledRegionId = metrics!.id;
    const disableRegion = await admin
      .from("content_regions")
      .update({ is_editable: false })
      .eq("id", toggledRegionId);
    expect(disableRegion.error).toBeNull();

    const nonEditable = await page.evaluate(
      async ({ draftId, regionId, revisionId }) => {
        const response = await fetch("/api/webmcp/edit-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            changeset_id: draftId,
            region_id: regionId,
            expected_revision_id: revisionId,
            patch: {
              items: [
                { value: "40%", label: "less time lost to status hunting" },
                { value: "2.5×", label: "faster evidence-to-decision cycles" },
                { value: "1", label: "shared source of launch truth" },
              ],
            },
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      {
        draftId: changesetId,
        regionId: metrics!.id,
        revisionId: metrics!.revision_id,
      },
    );
    expect(nonEditable).toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_INPUT" } },
    });
    await admin
      .from("content_regions")
      .update({ is_editable: true })
      .eq("id", toggledRegionId);
    toggledRegionId = undefined;

    const concurrent = await page.evaluate(
      async ({ draftId, regionId, revisionId }) => {
        const send = (patch: Record<string, unknown>) =>
          fetch("/api/webmcp/edit-content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              changeset_id: draftId,
              region_id: regionId,
              expected_revision_id: revisionId,
              expected_item_version: 1,
              patch,
            }),
          }).then(async (response) => ({
            status: response.status,
            body: await response.json(),
          }));

        return Promise.all([
          send({ heading: "One concurrent draft heading" }),
          send({ body: "One concurrent draft body wins without losing silently." }),
        ]);
      },
      {
        draftId: changesetId,
        regionId: hero!.id,
        revisionId: hero!.revision_id,
      },
    );
    expect(concurrent.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(
      concurrent.find((result) => result.status === 409)?.body,
    ).toMatchObject({ error: { code: "REVISION_CONFLICT" } });

    const versionAfterRace = await admin
      .from("changeset_items")
      .select("item_version")
      .eq("changeset_id", changesetId)
      .eq("region_id", hero!.id)
      .single();
    expect(versionAfterRace.data?.item_version).toBe(2);

    const faq = (await callTool(page, "list_editable_regions", {
      page: "faq",
    })) as {
      regions: Array<{
        id: string;
        key: string;
        revision_id: string;
      }>;
    };
    const cancellation = faq.regions.find(
      (region) => region.key === "faq.cancel",
    );
    expect(cancellation).toBeDefined();

    const concurrentFirstEdits = await page.evaluate(
      async ({ draftId, regionId, revisionId }) => {
        const send = (answer: string) =>
          fetch("/api/webmcp/edit-content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              changeset_id: draftId,
              region_id: regionId,
              expected_revision_id: revisionId,
              patch: { answer },
            }),
          }).then(async (response) => ({
            status: response.status,
            body: await response.json(),
          }));

        return Promise.all([
          send("Cancellation remains available before the next billing date."),
          send("Exports remain available throughout the paid workspace period."),
        ]);
      },
      {
        draftId: changesetId,
        regionId: cancellation!.id,
        revisionId: cancellation!.revision_id,
      },
    );
    expect(
      concurrentFirstEdits.map((result) => result.status).sort(),
    ).toEqual([200, 409]);
    expect(
      concurrentFirstEdits.find((result) => result.status === 409)?.body,
    ).toMatchObject({ error: { code: "REVISION_CONFLICT" } });

    const firstInsertCount = await admin
      .from("changeset_items")
      .select("id", { count: "exact", head: true })
      .eq("changeset_id", changesetId)
      .eq("region_id", cancellation!.id);
    expect(firstInsertCount.count).toBe(1);
  } finally {
    if (toggledRegionId) {
      await admin
        .from("content_regions")
        .update({ is_editable: true })
        .eq("id", toggledRegionId);
    }
    if (changesetId) {
      await admin.from("changesets").delete().eq("id", changesetId);
    }
  }
});
