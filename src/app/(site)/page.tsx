import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { HomePageView } from "@/components/pages/HomePageView";
import { resolveContentPage } from "@/lib/content/resolve-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Product context that ships",
  description:
    "Turn customer evidence into decisions and launch work without losing the context behind either.",
};

export default async function HomePage() {
  const page = await resolveContentPage("home");
  if (!page) notFound();

  return <HomePageView page={page} />;
}
