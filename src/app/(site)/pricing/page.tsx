import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PricingPageView } from "@/components/pages/PricingPageView";
import { resolveContentPage } from "@/lib/content/resolve-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Flexible monthly access or an annual rollout for teams standardizing product operations.",
};

export default async function PricingPage() {
  const page = await resolveContentPage("pricing");
  if (!page) notFound();

  return <PricingPageView page={page} />;
}
