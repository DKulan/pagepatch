import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FaqPageView } from "@/components/pages/FaqPageView";
import { resolveContentPage } from "@/lib/content/resolve-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Straight answers about PagePatch trials, rollout, billing, and control.",
};

export default async function FaqPage() {
  const page = await resolveContentPage("faq");
  if (!page) notFound();

  return <FaqPageView page={page} />;
}
