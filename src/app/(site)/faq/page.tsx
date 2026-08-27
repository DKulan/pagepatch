import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ContentRegion } from "@/components/content/ContentRegion";
import {
  requireRegion,
  resolveContentPage,
} from "@/lib/content/resolve-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Straight answers about PagePatch trials, rollout, billing, and control.",
};

export default async function FaqPage() {
  const page = await resolveContentPage("faq");
  if (!page) notFound();

  const intro = requireRegion(page, "faq.intro", "section_intro");
  const questions = [
    requireRegion(page, "faq.monthly-billing", "faq_item"),
    requireRegion(page, "faq.annual-rollout", "faq_item"),
    requireRegion(page, "faq.existing-customers", "faq_item"),
    requireRegion(page, "faq.cancel", "faq_item"),
  ];

  return (
    <main>
      <section className="relative overflow-hidden bg-[#07110d] px-6 pt-40 pb-24 text-white sm:px-10 sm:pt-48 sm:pb-28 lg:px-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_25%,rgba(70,211,151,0.15),transparent_30%),radial-gradient(circle_at_85%_70%,rgba(126,103,247,0.14),transparent_32%)]" />
        <div className="relative">
          <ContentRegion region={intro} />
        </div>
      </section>

      <section className="bg-[#f7f9f7] px-6 py-16 sm:px-10 sm:py-24 lg:px-16">
        <div className="mx-auto max-w-4xl">
          <p className="mb-5 font-mono text-xs tracking-[0.18em] text-emerald-700 uppercase">
            Billing and workspace policy
          </p>
          <div className="border-t border-slate-200">
            {questions.map((region) => (
              <ContentRegion key={region.key} region={region} />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
