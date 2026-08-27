import { expect, test } from "@playwright/test";

test("registers and executes the read-only WebMCP probe", async ({ page }) => {
  await page.addInitScript(() => {
    const tools = new Map<string, unknown>();

    Object.defineProperty(window, "__pagepatchTools", {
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

  await page.goto("/");

  await expect(page.getByTestId("webmcp-status")).toHaveText(
    "WebMCP probe registered",
  );

  const result = await page.evaluate(async () => {
    const tools = (
      window as typeof window & {
        __pagepatchTools: Map<
          string,
          {
            execute: (
              input: Record<string, unknown>,
              options: { signal: AbortSignal },
            ) => Promise<unknown>;
          }
        >;
      }
    ).__pagepatchTools;
    const probe = tools.get("get_pagepatch_probe");
    const imageProbe = tools.get("probe_image_handoff");
    if (!probe || !imageProbe) throw new Error("Probe tools were not registered");

    return {
      probe: await probe.execute(
        {},
        { signal: new AbortController().signal },
      ),
      image: await imageProbe.execute(
        { source_reference: "https://example.com/launch.png" },
        { signal: new AbortController().signal },
      ),
    };
  });

  expect(result.probe).toMatchObject({
    ok: true,
    transport: "structured-json",
  });
  expect(result.image).toMatchObject({
    referenceKind: "https",
    siteReadableCandidate: true,
    persisted: false,
  });
});
