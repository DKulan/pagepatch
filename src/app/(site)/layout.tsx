import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { AuthorToolBridge } from "@/components/webmcp/AuthorToolBridge";
import { getViewer } from "@/lib/auth/viewer";
import { listPublishedNavigation } from "@/lib/content/repository";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const [navigation, viewer] = await Promise.all([
    listPublishedNavigation(),
    getViewer(),
  ]);

  return (
    <>
      <SiteHeader navigation={navigation} viewer={viewer} />
      {viewer?.role === "author" ? (
        <AuthorToolBridge displayName={viewer.displayName} />
      ) : null}
      {children}
      <SiteFooter />
    </>
  );
}
