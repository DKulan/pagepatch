import { notFound, redirect } from "next/navigation";

import { FaqPageView } from "@/components/pages/FaqPageView";
import { HomePageView } from "@/components/pages/HomePageView";
import { PricingPageView } from "@/components/pages/PricingPageView";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { AuthorizationError } from "@/lib/auth/authorization-error";
import { requireAuthor } from "@/lib/auth/viewer";
import { pageSlugSchema } from "@/lib/content/contracts";
import {
  listPublishedNavigation,
} from "@/lib/content/repository";
import { resolveContentPage } from "@/lib/content/resolve-content";
import { WebMcpServiceError } from "@/lib/webmcp/errors";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PreviewRenderPage(
  props: PageProps<"/preview/[changesetId]/render/[pageSlug]">,
) {
  const { changesetId, pageSlug: rawPageSlug } = await props.params;
  const parsedPage = pageSlugSchema.safeParse(rawPageSlug);
  if (!parsedPage.success) notFound();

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

  let page: Awaited<ReturnType<typeof resolveContentPage>>;
  let navigation: Awaited<ReturnType<typeof listPublishedNavigation>>;
  try {
    [page, navigation] = await Promise.all([
      resolveContentPage(parsedPage.data, {
        mode: "changeset",
        changesetId,
        authorId: author.id,
      }),
      listPublishedNavigation(),
    ]);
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
  if (!page) notFound();

  const pageView =
    parsedPage.data === "home" ? (
      <HomePageView page={page} />
    ) : parsedPage.data === "pricing" ? (
      <PricingPageView page={page} />
    ) : (
      <FaqPageView page={page} />
    );

  return (
    <>
      <SiteHeader navigation={navigation} viewer={author} />
      {pageView}
      <SiteFooter />
    </>
  );
}
