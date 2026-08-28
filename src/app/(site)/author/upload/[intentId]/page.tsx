import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ImageUploadHandoff } from "@/components/author/ImageUploadHandoff";
import { AuthorizationError } from "@/lib/auth/authorization-error";
import { requireAuthor } from "@/lib/auth/viewer";
import { getUploadIntent } from "@/lib/assets/service";
import { imageSlotPolicySchema } from "@/lib/assets/image-policy";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Private image handoff",
  robots: { index: false, follow: false },
};

export default async function ImageUploadPage(
  props: PageProps<"/author/upload/[intentId]">,
) {
  const { intentId } = await props.params;
  if (!z.uuid().safeParse(intentId).success) notFound();

  let author: Awaited<ReturnType<typeof requireAuthor>>;
  try {
    author = await requireAuthor();
  } catch (error) {
    if (
      error instanceof AuthorizationError &&
      error.code === "UNAUTHENTICATED"
    ) {
      redirect(`/login?next=/author`);
    }
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  let upload: Awaited<ReturnType<typeof getUploadIntent>>;
  try {
    upload = await getUploadIntent(author.id, intentId);
  } catch (error) {
    if (error instanceof WebMcpServiceError) notFound();
    throw error;
  }
  const recommendation = imageSlotPolicySchema.parse(
    upload.slot.recommendation,
  );
  const isPending = upload.intent.status === "pending";
  const receiptHeading =
    upload.changeset.status === "rejected"
      ? "Draft rejected; image not published."
      : upload.changeset.status === "published" &&
          upload.proposal?.status === "accepted"
        ? "Image published with the approved draft."
        : upload.changeset.status === "published"
          ? "This candidate was not published."
          : upload.proposal?.status === "accepted"
            ? "Image staged in the draft."
            : upload.proposal?.status === "cancelled"
              ? "Image proposal cancelled."
              : upload.proposal?.status === "pending"
                ? "Candidate ready for a decision."
                : upload.intent.status === "failed"
                  ? "Image processing failed."
                  : upload.intent.status === "expired"
                    ? "Upload handoff expired."
                    : "Private image processing is underway.";
  const receiptBody =
    upload.changeset.status === "rejected"
      ? "The website rejection is final for this draft. The candidate was not published, its private renditions are being removed, and the live website remains unchanged."
      : upload.changeset.status === "published" &&
          upload.proposal?.status === "accepted"
        ? "This candidate was included in the atomic website publication. The decision receipt remains available in PagePatch history."
        : upload.changeset.status === "published"
          ? "Another candidate was selected for this publication. PagePatch cancelled this proposal and removes any superseded private renditions."
          : upload.proposal?.status === "accepted"
            ? "The normalized candidate is staged but not published. Continue validation in ChatGPT, then review the exact website preview before making any decision."
            : upload.proposal?.status === "cancelled"
              ? "The candidate was not staged. Its private renditions are being removed and the live website remains unchanged."
              : upload.proposal?.status === "pending"
                ? "Return to ChatGPT with this proposal ID. Ask it to explain the crop, dimensions, format, bytes, and renditions before you explicitly choose proceed or cancel."
                : upload.intent.status === "failed"
                  ? "PagePatch rejected or could not process this upload. Return to the author workspace and prepare a new handoff if you want to try again."
                  : upload.intent.status === "expired"
                    ? "This short-lived handoff can no longer accept an upload. Return to the author workspace and ask the agent to prepare another one."
                    : "PagePatch has reserved the private upload and is processing it. If this state persists, return to the author workspace and prepare a new handoff.";

  return (
    <main className="min-h-screen bg-[#07110d] px-6 pt-40 pb-24 text-white sm:px-10 sm:pt-48 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <p className="font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
          {isPending ? "Authenticated image handoff" : "Private upload receipt"}
        </p>
        <h1 className="mt-5 max-w-3xl text-5xl font-semibold tracking-[-0.055em] sm:text-6xl">
          {isPending ? "Bring the image into PagePatch." : receiptHeading}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
          {isPending
            ? "ChatGPT can understand the pasted image but cannot expose its bytes to WebMCP. Paste or drop the same file here; every later agent call uses only the private proposal ID."
            : receiptBody}
        </p>

        <div className="mt-12">
          {isPending ? (
            <ImageUploadHandoff
              altText={upload.intent.alt_text}
              expiresAt={upload.intent.expires_at}
              filename={upload.intent.declared_filename}
              intentId={upload.intent.id}
              recommendation={recommendation}
            />
          ) : (
            <section
              aria-label="Private image upload receipt"
              className="max-w-3xl rounded-3xl border border-white/10 bg-white/[0.045] p-6 sm:p-8"
            >
              <div className="grid gap-4 text-sm sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
                  <p className="font-mono text-[10px] tracking-[0.16em] text-slate-300 uppercase">
                    Upload status
                  </p>
                  <p className="mt-2 font-medium text-white">
                    {upload.intent.status}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
                  <p className="font-mono text-[10px] tracking-[0.16em] text-slate-300 uppercase">
                    Proposal status
                  </p>
                  <p className="mt-2 font-medium text-white">
                    {upload.proposal?.status ?? "not created"}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
                  <p className="font-mono text-[10px] tracking-[0.16em] text-slate-300 uppercase">
                    Changeset status
                  </p>
                  <p className="mt-2 font-medium text-white">
                    {upload.changeset.status}
                  </p>
                </div>
              </div>

              {upload.proposal ? (
                <div className="mt-5 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.07] p-4">
                  <p className="font-mono text-[10px] tracking-[0.16em] text-emerald-200 uppercase">
                    Proposal ID
                  </p>
                  <p
                    className="mt-2 break-all font-mono text-sm text-emerald-100"
                    data-testid="image-proposal-id"
                  >
                    {upload.proposal.id}
                  </p>
                </div>
              ) : null}

              <div className="mt-6 flex flex-wrap gap-3">
                {upload.changeset.status === "ready" ? (
                  <Link
                    className="rounded-full bg-emerald-300 px-5 py-3 text-sm font-semibold text-[#07110d] transition hover:bg-emerald-200"
                    href={`/preview/${upload.changeset.id}`}
                  >
                    Review validated draft
                  </Link>
                ) : upload.changeset.status === "published" ||
                  upload.changeset.status === "rejected" ? (
                  <Link
                    className="rounded-full bg-emerald-300 px-5 py-3 text-sm font-semibold text-[#07110d] transition hover:bg-emerald-200"
                    href={`/preview/${upload.changeset.id}`}
                  >
                    View decision receipt
                  </Link>
                ) : null}
                <Link
                  className="rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/30 hover:bg-white/[0.06]"
                  href="/author"
                >
                  Return to author workspace
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
