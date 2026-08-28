import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

const admin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

let authorId: string;

beforeAll(async () => {
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
  const author = users.data.users.find(
    (user) => user.email === process.env.DEMO_AUTHOR_EMAIL,
  );
  if (!author) throw new Error("Seeded author is missing");
  authorId = author.id;
});

describe("image proposal supersession", () => {
  it("stages one candidate and cancels the older proposal atomically", async () => {
    const changesetId = crypto.randomUUID();
    const firstIntentId = crypto.randomUUID();
    const secondIntentId = crypto.randomUUID();
    const firstProposalId = crypto.randomUUID();
    const secondProposalId = crypto.randomUUID();
    const firstAssetId = crypto.randomUUID();
    const secondAssetId = crypto.randomUUID();
    const imageRegion = await admin
      .from("content_regions")
      .select("id, current_revision_id")
      .eq("region_key", "home.hero.image")
      .single();
    if (imageRegion.error || !imageRegion.data) throw imageRegion.error;

    try {
      const changeset = await admin.from("changesets").insert({
        id: changesetId,
        owner_id: authorId,
        title: "Image proposal supersession fixture",
      });
      if (changeset.error) throw changeset.error;

      const assets = await admin.from("assets").insert([
        {
          id: firstAssetId,
          owner_id: authorId,
          storage_path: `${authorId}/test/${firstAssetId}/1600x900.webp`,
          delivery_path: `/api/assets/${firstAssetId}`,
          mime: "image/webp",
          width: 1600,
          height: 900,
          bytes: 100,
          sha256: "1".repeat(64),
          renditions: [],
          lifecycle: "draft",
        },
        {
          id: secondAssetId,
          owner_id: authorId,
          storage_path: `${authorId}/test/${secondAssetId}/1600x900.webp`,
          delivery_path: `/api/assets/${secondAssetId}`,
          mime: "image/webp",
          width: 1600,
          height: 900,
          bytes: 100,
          sha256: "2".repeat(64),
          renditions: [],
          lifecycle: "draft",
        },
      ]);
      if (assets.error) throw assets.error;

      const expiresAt = new Date(Date.now() + 60_000).toISOString();
      const intents = await admin.from("upload_intents").insert([
        {
          id: firstIntentId,
          owner_id: authorId,
          changeset_id: changesetId,
          region_id: imageRegion.data.id,
          alt_text: "Older candidate",
          object_path: `${authorId}/test/${firstIntentId}/source`,
          status: "processed",
          expires_at: expiresAt,
        },
        {
          id: secondIntentId,
          owner_id: authorId,
          changeset_id: changesetId,
          region_id: imageRegion.data.id,
          alt_text: "Selected candidate",
          object_path: `${authorId}/test/${secondIntentId}/source`,
          status: "processed",
          expires_at: expiresAt,
        },
      ]);
      if (intents.error) throw intents.error;

      const proposals = await admin.from("image_proposals").insert([
        {
          id: firstProposalId,
          upload_intent_id: firstIntentId,
          owner_id: authorId,
          changeset_id: changesetId,
          region_id: imageRegion.data.id,
          base_revision_id: imageRegion.data.current_revision_id,
          candidate_asset_id: firstAssetId,
          alt_text: "Older candidate",
          source_metadata: {},
          transform: {},
          warnings: [],
        },
        {
          id: secondProposalId,
          upload_intent_id: secondIntentId,
          owner_id: authorId,
          changeset_id: changesetId,
          region_id: imageRegion.data.id,
          base_revision_id: imageRegion.data.current_revision_id,
          candidate_asset_id: secondAssetId,
          alt_text: "Selected candidate",
          source_metadata: {},
          transform: {},
          warnings: [],
        },
      ]);
      if (proposals.error) throw proposals.error;

      const accepted = await admin
        .rpc("accept_image_proposal", {
          p_proposal_id: secondProposalId,
          p_owner_id: authorId,
          p_expected_draft_version: 0,
          p_expected_item_version: 0,
        })
        .single();
      if (accepted.error) throw accepted.error;

      const [proposalRows, assetRows, item] = await Promise.all([
        admin
          .from("image_proposals")
          .select("id, status")
          .eq("changeset_id", changesetId)
          .order("id"),
        admin
          .from("assets")
          .select("id, lifecycle")
          .in("id", [firstAssetId, secondAssetId])
          .order("id"),
        admin
          .from("changeset_items")
          .select("proposed_data")
          .eq("changeset_id", changesetId)
          .eq("region_id", imageRegion.data.id)
          .single(),
      ]);
      if (proposalRows.error || assetRows.error || item.error) {
        throw proposalRows.error ?? assetRows.error ?? item.error;
      }

      expect(accepted.data).toMatchObject({
        proposal_status: "accepted",
        item_version: 1,
        draft_version: 1,
      });
      expect(proposalRows.data).toEqual(
        expect.arrayContaining([
          { id: firstProposalId, status: "cancelled" },
          { id: secondProposalId, status: "accepted" },
        ]),
      );
      expect(assetRows.data).toEqual(
        expect.arrayContaining([
          { id: firstAssetId, lifecycle: "orphaned" },
          { id: secondAssetId, lifecycle: "draft" },
        ]),
      );
      expect(item.data.proposed_data).toMatchObject({
        assetId: secondAssetId,
        alt: "Selected candidate",
      });
    } finally {
      await admin.from("image_proposals").delete().eq("changeset_id", changesetId);
      await admin.from("upload_intents").delete().eq("changeset_id", changesetId);
      await admin.from("changesets").delete().eq("id", changesetId);
      await admin.from("assets").delete().in("id", [firstAssetId, secondAssetId]);
    }
  });
});
