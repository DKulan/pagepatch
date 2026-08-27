import { expect, test } from "@playwright/test";

test("serves a restrictive browser security-header baseline", async ({ page }) => {
  const response = await page.goto("/");
  const headers = response?.headers() ?? {};

  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("renders database-backed public content without authentication", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Turn scattered feedback into shipped momentum.",
    }),
  ).toBeVisible();
  await expect(page.locator('[data-region-key="home.hero.copy"]')).toHaveAttribute(
    "data-region-revision",
    /^[0-9a-f-]{36}$/,
  );
  await expect(page.getByText("two full weeks")).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: "A calm PagePatch workspace organizing research signals into a launch plan",
    }),
  ).toBeVisible();
});

test("keeps monthly, annual, and existing-customer policy distinct", async ({
  page,
}) => {
  await page.goto("/pricing");

  await expect(page.getByText("No charge for 14 days.")).toBeVisible();
  await expect(page.getByText("guided 30-day rollout")).toBeVisible();
  await expect(page.getByText("Your current terms stay yours.")).toBeVisible();
});

test("uses accessible FAQ disclosures for differently worded policy", async ({
  page,
}) => {
  await page.goto("/faq");

  const question = page.getByText("When will a new monthly workspace be charged?");
  await question.click();
  await expect(page.getByText("Billing starts on day 15")).toBeVisible();
});

test("does not register feasibility tools on the public site", async ({ page }) => {
  await page.addInitScript(() => {
    const names: string[] = [];
    Object.defineProperty(window, "__registeredToolNames", { value: names });
    Object.defineProperty(Document.prototype, "modelContext", {
      configurable: true,
      get() {
        return {
          async registerTool(tool: { name: string }) {
            names.push(tool.name);
          },
        };
      },
    });
  });

  await page.goto("/");
  const names = await page.evaluate(
    () =>
      (
        window as typeof window & { __registeredToolNames: string[] }
      ).__registeredToolNames,
  );

  expect(names).toEqual([]);
});

test("has no horizontal overflow at a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));

  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  await expect(page.getByRole("link", { name: "Author access" })).toBeVisible();
  await page.getByText("Menu", { exact: true }).click();
  await expect(
    page.getByRole("navigation", { name: "Mobile primary" }).getByRole("link", {
      name: "Pricing",
    }),
  ).toBeVisible();
});
