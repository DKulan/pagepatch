import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ContentRegion } from "@/components/content/ContentRegion";
import {
  requireRegion,
  resolveContentPage,
} from "@/lib/content/resolve-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Flexible monthly access or an annual rollout for teams standardizing product operations.",
};

export default async function PricingPage() {
  const page = await resolveContentPage("pricing");
  if (!page) notFound();

  const intro = requireRegion(page, "pricing.intro", "section_intro");
  const monthly = requireRegion(page, "pricing.monthly", "pricing_plan");
  const annual = requireRegion(page, "pricing.annual", "pricing_plan");
  const existingCustomers = requireRegion(
    page,
    "pricing.existing-customers",
    "policy_note",
  );

  return (
    <main className="min-h-screen bg-[#07110d] px-6 pt-40 pb-24 text-white sm:px-10 sm:pt-48 sm:pb-32 lg:px-16">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(70,211,151,0.14),transparent_28%),radial-gradient(circle_at_82%_42%,rgba(126,103,247,0.15),transparent_34%)]" />
      <div className="relative mx-auto max-w-6xl">
        <ContentRegion region={intro} />

        <section aria-label="Plans" className="mt-16 grid items-stretch gap-6 lg:grid-cols-2">
          <ContentRegion region={monthly} />
          <ContentRegion region={annual} />
        </section>

        <div className="mt-8">
          <ContentRegion region={existingCustomers} />
        </div>

        <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-6 text-slate-400">
          Prices are shown in USD. Cancel before the next billing date; export
          remains available throughout the paid period.
        </p>
      </div>
    </main>
  );
}
