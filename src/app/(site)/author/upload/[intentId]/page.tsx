import type { Metadata } from "next";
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
  if (upload.intent.status !== "pending") notFound();
  const recommendation = imageSlotPolicySchema.parse(
    upload.slot.recommendation,
  );

  return (
    <main className="min-h-screen bg-[#07110d] px-6 pt-40 pb-24 text-white sm:px-10 sm:pt-48 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <p className="font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
          Authenticated image handoff
        </p>
        <h1 className="mt-5 max-w-3xl text-5xl font-semibold tracking-[-0.055em] sm:text-6xl">
          Bring the image into PagePatch.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
          ChatGPT can understand the pasted image but cannot expose its bytes to
          WebMCP. Paste or drop the same file here; every later agent call uses
          only the private proposal ID.
        </p>

        <div className="mt-12">
          <ImageUploadHandoff
            altText={upload.intent.alt_text}
            expiresAt={upload.intent.expires_at}
            filename={upload.intent.declared_filename}
            intentId={upload.intent.id}
            recommendation={recommendation}
          />
        </div>
      </div>
    </main>
  );
}
