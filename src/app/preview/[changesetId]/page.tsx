import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { PreviewWorkspace } from "@/components/author/PreviewWorkspace";
import { AuthorToolBridge } from "@/components/webmcp/AuthorToolBridge";
import { AuthorizationError } from "@/lib/auth/authorization-error";
import { requireAuthor } from "@/lib/auth/viewer";
import { getChangesetReview } from "@/lib/changesets/preview";
import type { ChangesetReview } from "@/lib/changesets/review-contracts";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Private preview",
  robots: { index: false, follow: false },
};

export default async function PreviewPage(
  props: PageProps<"/preview/[changesetId]">,
) {
  const { changesetId } = await props.params;
  if (!z.uuid().safeParse(changesetId).success) notFound();

  let author: Awaited<ReturnType<typeof requireAuthor>>;
  try {
    author = await requireAuthor();
  } catch (error) {
    if (
      error instanceof AuthorizationError &&
      error.code === "UNAUTHENTICATED"
    ) {
      redirect(`/login?next=/preview/${encodeURIComponent(changesetId)}`);
    }
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  let review: ChangesetReview;
  try {
    review = await getChangesetReview(author.id, changesetId);
  } catch (error) {
    if (
      error instanceof WebMcpServiceError &&
      (error.code === "NOT_FOUND" ||
        error.code === "INVALID_STATE" ||
        error.code === "REVISION_CONFLICT")
    ) {
      notFound();
    }
    throw error;
  }

  return (
    <>
      <AuthorToolBridge displayName={author.displayName} />
      <PreviewWorkspace review={review} />
    </>
  );
}
