import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { listPublishedNavigation } from "@/lib/content/repository";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const navigation = await listPublishedNavigation();

  return (
    <>
      <SiteHeader navigation={navigation} />
      {children}
      <SiteFooter />
    </>
  );
}
