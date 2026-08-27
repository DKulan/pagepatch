// @vitest-environment node

import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !publishableKey || !secretKey) {
  throw new Error("Local Supabase environment is required for integration tests");
}

const anonymous = createClient<Database>(url, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const admin = createClient<Database>(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

describe("published content RLS", () => {
  it("exposes deterministic current regions to anonymous visitors", async () => {
    const { data, error } = await anonymous
      .from("published_content")
      .select("page_slug, region_key, revision_number")
      .order("page_slug")
      .order("region_sort_order");

    expect(error).toBeNull();
    expect(data).toHaveLength(14);
    expect(data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          page_slug: "home",
          region_key: "home.hero.copy",
          revision_number: expect.any(Number),
        }),
      ]),
    );
  });

  it("hides superseded immutable revisions from anonymous visitors", async () => {
    const anonymousResult = await anonymous
      .from("content_revisions")
      .select("revision_number")
      .eq("region_id", "11000000-0000-4000-8000-000000000001")
      .order("revision_number");
    const adminResult = await admin
      .from("content_revisions")
      .select("revision_number")
      .eq("region_id", "11000000-0000-4000-8000-000000000001")
      .order("revision_number");

    expect(anonymousResult.error).toBeNull();
    expect(anonymousResult.data).toHaveLength(1);
    expect(adminResult.error).toBeNull();
    expect(adminResult.data).toEqual(
      expect.arrayContaining([
        { revision_number: 1 },
        anonymousResult.data![0],
      ]),
    );
    expect(adminResult.data!.length).toBeGreaterThan(
      anonymousResult.data!.length,
    );
  });

  it("allows no anonymous content mutation", async () => {
    const mutation = await anonymous
      .from("pages")
      .update({ title: "Unauthorized title" })
      .eq("slug", "home")
      .select("id");
    const current = await anonymous
      .from("pages")
      .select("title")
      .eq("slug", "home")
      .single();

    expect(mutation.error?.code).toBe("42501");
    expect(mutation.data).toBeNull();
    expect(current.data?.title).toBe("PagePatch");
  });

  it("rejects revision updates even for the administrative test client", async () => {
    const result = await admin
      .from("content_revisions")
      .update({ change_note: "mutated" })
      .eq("id", "11900000-0000-4000-8000-000000000001");

    expect(result.error?.message).toContain("content revisions are immutable");
  });

  it("rejects revision deletes even for the administrative test client", async () => {
    const result = await admin
      .from("content_revisions")
      .delete()
      .eq("id", "11800000-0000-4000-8000-000000000001");

    expect(result.error?.message).toContain("content revisions are immutable");
  });
});
