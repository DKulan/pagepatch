import { ContentRegion } from "@/components/content/ContentRegion";
import type { ResolvedPage } from "@/lib/content/contracts";
import { requireRegion } from "@/lib/content/resolve-content";

export function HomePageView({ page }: { page: ResolvedPage }) {
  const hero = requireRegion(page, "home.hero.copy", "hero");
  const heroImage = requireRegion(page, "home.hero.image", "image");
  const metrics = requireRegion(page, "home.metrics", "metrics");
  const features = requireRegion(page, "home.features", "feature_grid");
  const closing = requireRegion(page, "home.closing", "cta");

  return (
    <main>
      <section className="relative overflow-hidden bg-[#07110d] px-6 pt-40 pb-24 text-white sm:px-10 sm:pt-48 sm:pb-32 lg:px-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_8%_18%,rgba(70,211,151,0.16),transparent_30%),radial-gradient(circle_at_92%_68%,rgba(126,103,247,0.16),transparent_34%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-16 lg:grid-cols-[0.92fr_1.08fr] lg:gap-14">
          <ContentRegion region={hero} />
          <ContentRegion priority region={heroImage} />
        </div>
      </section>

      <section className="bg-[#f7f9f7] px-6 py-16 sm:px-10 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <ContentRegion region={metrics} />
          <ContentRegion region={features} />
          <ContentRegion region={closing} />
        </div>
      </section>
    </main>
  );
}
