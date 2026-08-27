// @vitest-environment node

import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import type { Database, Json } from "@/types/database";

const required = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  secretKey: process.env.SUPABASE_SECRET_KEY,
  authorEmail: process.env.DEMO_AUTHOR_EMAIL,
  authorPassword: process.env.DEMO_AUTHOR_PASSWORD,
  visitorEmail: process.env.DEMO_VISITOR_EMAIL,
  visitorPassword: process.env.DEMO_VISITOR_PASSWORD,
};

if (Object.values(required).some((value) => !value)) {
  throw new Error("Local Supabase and demo-account environment is required");
}

const config = {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
} as const;
const anonymous = createClient<Database>(required.url!, required.publishableKey!, config);
const author = createClient<Database>(required.url!, required.publishableKey!, config);
const visitor = createClient<Database>(required.url!, required.publishableKey!, config);
const admin = createClient<Database>(required.url!, required.secretKey!, config);

let authorId: string;
let visitorId: string;

beforeAll(async () => {
  const authorResult = await author.auth.signInWithPassword({
    email: required.authorEmail!,
    password: required.authorPassword!,
  });
  const visitorResult = await visitor.auth.signInWithPassword({
    email: required.visitorEmail!,
    password: required.visitorPassword!,
  });

  if (authorResult.error) throw authorResult.error;
  if (visitorResult.error) throw visitorResult.error;
  authorId = authorResult.data.user.id;
  visitorId = visitorResult.data.user.id;
});

describe("application roles", () => {
  it("seeds authoritative author and visitor profiles", async () => {
    const { data, error } = await admin
      .from("profiles")
      .select("user_id, role")
      .in("user_id", [authorId, visitorId]);

    expect(error).toBeNull();
    expect(data).toEqual(
      expect.arrayContaining([
        { user_id: authorId, role: "author" },
        { user_id: visitorId, role: "visitor" },
      ]),
    );
  });

  it("does not let a visitor promote their own profile", async () => {
    const mutation = await visitor
      .from("profiles")
      .update({ role: "author" })
      .eq("user_id", visitorId)
      .select("role");
    const current = await visitor
      .from("profiles")
      .select("role")
      .eq("user_id", visitorId)
      .single();

    expect(mutation.error?.code).toBe("42501");
    expect(mutation.data).toBeNull();
    expect(current.data?.role).toBe("visitor");
  });

  it("limits profile reads to the signed-in user", async () => {
    const { data, error } = await author
      .from("profiles")
      .select("user_id")
      .eq("user_id", visitorId);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("does not grant direct draft-table mutation to browser clients", async () => {
    const result = await author.from("changesets").insert({
      owner_id: authorId,
      title: "Bypass attempt",
      summary: "Must go through the validated same-origin server endpoint",
    });

    expect(result.error).not.toBeNull();
  });

  it("does not expose publication RPCs to authenticated browser clients", async () => {
    const result = await author.rpc("publish_changeset", {
      p_changeset_id: "00000000-0000-4000-8000-000000000001",
      p_owner_id: authorId,
      p_expected_draft_version: 0,
      p_manifest_hash: "a".repeat(64),
    });

    expect(result.error).not.toBeNull();
    expect(result.error?.message.toLowerCase()).toContain("permission");
  });

  it("limits persisted draft reads to the owning author", async () => {
    const created = await admin
      .from("changesets")
      .insert({
        owner_id: authorId,
        title: `RLS fixture ${crypto.randomUUID()}`,
        summary: "Ownership visibility test",
      })
      .select("id")
      .single();
    if (created.error || !created.data) throw created.error;

    const authorRead = await author
      .from("changesets")
      .select("id")
      .eq("id", created.data.id);
    const visitorRead = await visitor
      .from("changesets")
      .select("id")
      .eq("id", created.data.id);

    expect(authorRead.data).toEqual([{ id: created.data.id }]);
    expect(visitorRead.data).toEqual([]);

    const cleanup = await admin
      .from("changesets")
      .delete()
      .eq("id", created.data.id);
    expect(cleanup.error).toBeNull();
  });
});

describe("private asset storage policies", () => {
  it("marks a staged draft asset orphaned when its changeset is rejected", async () => {
    const assetId = crypto.randomUUID();
    const changeset = await admin
      .from("changesets")
      .insert({
        owner_id: authorId,
        title: `Rejected image fixture ${assetId.slice(0, 8)}`,
      })
      .select("id")
      .single();
    if (changeset.error || !changeset.data) throw changeset.error;
    const imageRegion = await admin
      .from("content_regions")
      .select("id, current_revision_id")
      .eq("region_key", "home.hero.image")
      .single();
    if (imageRegion.error || !imageRegion.data) throw imageRegion.error;

    const asset = await admin.from("assets").insert({
      id: assetId,
      owner_id: authorId,
      storage_path: `${authorId}/test/${assetId}/1600x900.webp`,
      delivery_path: `/api/assets/${assetId}`,
      mime: "image/webp",
      width: 1600,
      height: 900,
      bytes: 10,
      sha256: "b".repeat(64),
      renditions: [] as Json,
      lifecycle: "draft",
    });
    if (asset.error) throw asset.error;
    const item = await admin.from("changeset_items").insert({
      changeset_id: changeset.data.id,
      region_id: imageRegion.data.id,
      base_revision_id: imageRegion.data.current_revision_id,
      proposed_data: { assetId, alt: "Rejected candidate" },
    });
    if (item.error) throw item.error;

    const rejected = await admin.rpc("reject_changeset", {
      p_changeset_id: changeset.data.id,
      p_owner_id: authorId,
      p_expected_draft_version: 0,
    });
    expect(rejected.error).toBeNull();
    const lifecycle = await admin
      .from("assets")
      .select("lifecycle")
      .eq("id", assetId)
      .single();
    expect(lifecycle.data?.lifecycle).toBe("orphaned");
  });

  it("blocks generic browser uploads so bytes require a signed intent", async () => {
    const marker = crypto.randomUUID();
    const authorPath = `${authorId}/policy-test/${marker}.png`;
    const visitorPath = `${visitorId}/policy-test/${marker}.png`;
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

    const ownUpload = await author.storage
      .from("pagepatch-assets")
      .upload(authorPath, bytes, { contentType: "image/png" });
    const crossUserUpload = await author.storage
      .from("pagepatch-assets")
      .upload(visitorPath, bytes, { contentType: "image/png" });
    const visitorUpload = await visitor.storage
      .from("pagepatch-assets")
      .upload(visitorPath, bytes, { contentType: "image/png" });
    const anonymousRead = await anonymous.storage
      .from("pagepatch-assets")
      .download(authorPath);

    expect(ownUpload.error).not.toBeNull();
    expect(crossUserUpload.error).not.toBeNull();
    expect(visitorUpload.error).not.toBeNull();
    expect(anonymousRead.error).not.toBeNull();
  });
});
