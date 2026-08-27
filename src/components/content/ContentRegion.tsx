import Image from "next/image";
import Link from "next/link";

import type {
  PublishedRegion,
  PublishedAsset,
} from "@/lib/content/contracts";

type ContentRegionProps = {
  region: PublishedRegion;
  priority?: boolean;
};

type ActionLinkProps = {
  href: string;
  label: string;
  variant?: "primary" | "secondary" | "dark";
};

const actionStyles = {
  primary:
    "bg-emerald-300 text-emerald-950 hover:bg-emerald-200 focus-visible:outline-emerald-300",
  secondary:
    "border border-white/15 bg-white/[0.04] text-white hover:bg-white/[0.09] focus-visible:outline-white",
  dark: "bg-[#102119] text-white hover:bg-[#1a3328] focus-visible:outline-[#102119]",
};

function ActionLink({
  href,
  label,
  variant = "primary",
}: ActionLinkProps) {
  const className = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-4 ${actionStyles[variant]}`;
  const content = (
    <>
      {label}
      <span aria-hidden="true">↗</span>
    </>
  );

  if (href.startsWith("https://")) {
    return (
      <a className={className} href={href} rel="noreferrer" target="_blank">
        {content}
      </a>
    );
  }

  return (
    <Link className={className} href={href}>
      {content}
    </Link>
  );
}

function RegionBoundary({
  region,
  children,
  className = "",
}: {
  region: PublishedRegion;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={className}
      data-region-key={region.key}
      data-region-kind={region.kind}
      data-region-revision={region.revisionId}
    >
      {children}
    </div>
  );
}

function HeroArtwork({
  asset,
  alt,
  priority,
}: {
  asset: PublishedAsset;
  alt: string;
  priority: boolean;
}) {
  return (
    <div className="relative">
      <div className="absolute -inset-8 rounded-[3rem] bg-[radial-gradient(circle_at_20%_20%,rgba(110,231,183,0.2),transparent_45%),radial-gradient(circle_at_90%_80%,rgba(139,127,255,0.22),transparent_45%)] blur-2xl" />
      <div className="relative overflow-hidden rounded-[2rem] border border-white/12 bg-white/[0.05] p-2 shadow-[0_40px_100px_rgba(0,0,0,0.45)]">
        <Image
          alt={alt}
          className="h-auto w-full rounded-[1.55rem]"
          height={asset.height}
          priority={priority}
          sizes="(max-width: 1024px) 92vw, 48vw"
          src={asset.src}
          unoptimized={asset.private}
          width={asset.width}
        />
      </div>
      <div className="absolute -right-3 -bottom-5 hidden rounded-2xl border border-white/15 bg-[#102019]/90 px-5 py-4 shadow-2xl backdrop-blur md:block">
        <p className="font-mono text-[10px] tracking-[0.2em] text-emerald-300 uppercase">
          Decision linked
        </p>
        <p className="mt-1 text-sm text-white">Launch brief · evidence intact</p>
      </div>
    </div>
  );
}

export function ContentRegion({ region, priority = false }: ContentRegionProps) {
  switch (region.kind) {
    case "hero":
      return (
        <RegionBoundary region={region}>
          <p className="font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
            {region.data.eyebrow}
          </p>
          <h1 className="mt-6 max-w-3xl text-5xl leading-[0.96] font-semibold tracking-[-0.06em] text-balance text-white sm:text-6xl lg:text-[5.4rem]">
            {region.data.heading}
          </h1>
          <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-300 sm:text-xl">
            {region.data.body}
          </p>
          <p className="mt-5 flex items-center gap-2 text-sm text-emerald-100">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-300" />
            {region.data.trialLine}
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ActionLink {...region.data.primaryCta} />
            <ActionLink {...region.data.secondaryCta} variant="secondary" />
          </div>
        </RegionBoundary>
      );

    case "image":
      return (
        <RegionBoundary region={region}>
          <HeroArtwork
            alt={region.data.alt}
            asset={region.asset}
            priority={priority}
          />
        </RegionBoundary>
      );

    case "metrics":
      return (
        <RegionBoundary
          className="grid border-y border-slate-200 md:grid-cols-3"
          region={region}
        >
          {region.data.items.map((item, index) => (
            <div
              className="px-6 py-8 first:pl-0 last:pr-0 md:border-r md:border-slate-200 md:px-10 md:last:border-r-0"
              key={item.label}
            >
              <p className="text-3xl font-semibold tracking-[-0.04em] text-slate-950">
                {item.value}
              </p>
              <p className="mt-2 max-w-[15rem] text-sm leading-6 text-slate-500">
                {item.label}
              </p>
              <span className="sr-only">Metric {index + 1}</span>
            </div>
          ))}
        </RegionBoundary>
      );

    case "feature_grid":
      return (
        <RegionBoundary className="py-24 sm:py-32" region={region}>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <p className="font-mono text-xs tracking-[0.2em] text-emerald-700 uppercase">
                {region.data.eyebrow}
              </p>
              <h2 className="mt-5 text-4xl font-semibold tracking-[-0.045em] text-balance text-slate-950 sm:text-5xl">
                {region.data.heading}
              </h2>
              <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
                {region.data.body}
              </p>
            </div>
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {region.data.items.map((item) => (
                <article className="grid gap-5 py-9 sm:grid-cols-[4rem_1fr]" key={item.number}>
                  <span className="font-mono text-sm text-emerald-700">{item.number}</span>
                  <div>
                    <h3 className="text-xl font-semibold tracking-[-0.025em] text-slate-950">
                      {item.title}
                    </h3>
                    <p className="mt-3 max-w-2xl leading-7 text-slate-600">{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </RegionBoundary>
      );

    case "section_intro":
      return (
        <RegionBoundary className="mx-auto max-w-3xl text-center" region={region}>
          <p className="font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
            {region.data.eyebrow}
          </p>
          <h1 className="mt-6 text-5xl font-semibold tracking-[-0.055em] text-balance text-white sm:text-6xl">
            {region.data.heading}
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-300">
            {region.data.body}
          </p>
        </RegionBoundary>
      );

    case "pricing_plan": {
      const isAnnual = region.audienceTags.includes("annual");

      return (
        <RegionBoundary
          className={`relative flex h-full flex-col rounded-[2rem] border p-7 sm:p-9 ${
            isAnnual
              ? "border-emerald-300/40 bg-emerald-300 text-emerald-950 shadow-[0_30px_90px_rgba(52,211,153,0.18)]"
              : "border-white/12 bg-white/[0.055] text-white"
          }`}
          region={region}
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-[-0.035em]">{region.data.name}</h2>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isAnnual ? "bg-emerald-950/10" : "bg-white/10 text-slate-200"
              }`}
            >
              {region.data.badge}
            </span>
          </div>
          <div className="mt-9 flex items-end gap-3">
            <span className="text-5xl font-semibold tracking-[-0.06em]">{region.data.price}</span>
            <span className={`pb-1 text-sm ${isAnnual ? "text-emerald-900/70" : "text-slate-400"}`}>
              {region.data.cadence}
            </span>
          </div>
          <p className={`mt-6 leading-7 ${isAnnual ? "text-emerald-950/75" : "text-slate-300"}`}>
            {region.data.description}
          </p>
          <p
            className={`mt-5 rounded-2xl px-4 py-3 text-sm leading-6 ${
              isAnnual ? "bg-white/45" : "bg-white/[0.06] text-emerald-100"
            }`}
          >
            {region.data.trialLine}
          </p>
          <ul className="mt-8 flex-1 space-y-3" role="list">
            {region.data.features.map((feature) => (
              <li className="flex gap-3 text-sm" key={feature}>
                <span aria-hidden="true" className="font-semibold">✓</span>
                {feature}
              </li>
            ))}
          </ul>
          <div className="mt-9">
            <ActionLink
              href={region.data.cta.href}
              label={region.data.cta.label}
              variant={isAnnual ? "dark" : "primary"}
            />
          </div>
        </RegionBoundary>
      );
    }

    case "policy_note":
      return (
        <RegionBoundary
          className="grid gap-5 rounded-[2rem] border border-violet-300/20 bg-violet-300/[0.08] p-7 sm:grid-cols-[0.45fr_1fr] sm:p-9"
          region={region}
        >
          <p className="font-mono text-xs tracking-[0.18em] text-violet-200 uppercase">
            {region.data.label}
          </p>
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.03em] text-white">
              {region.data.heading}
            </h2>
            <p className="mt-3 max-w-2xl leading-7 text-slate-300">{region.data.body}</p>
          </div>
        </RegionBoundary>
      );

    case "faq_item":
      return (
        <RegionBoundary region={region}>
          <details className="group border-b border-slate-200 py-1">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-left text-lg font-semibold tracking-[-0.02em] text-slate-950 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-4">
              {region.data.question}
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 transition group-open:rotate-45 group-open:border-emerald-300 group-open:bg-emerald-100 group-open:text-emerald-900"
              >
                +
              </span>
            </summary>
            <p className="max-w-3xl pb-7 pr-14 leading-7 text-slate-600">{region.data.answer}</p>
          </details>
        </RegionBoundary>
      );

    case "cta":
      return (
        <RegionBoundary
          className="relative overflow-hidden rounded-[2.5rem] bg-[#102119] px-7 py-14 text-center text-white sm:px-12 sm:py-20"
          region={region}
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(110,231,183,0.18),transparent_32%),radial-gradient(circle_at_85%_80%,rgba(139,127,255,0.2),transparent_34%)]" />
          <div className="relative mx-auto max-w-3xl">
            <p className="font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
              {region.data.eyebrow}
            </p>
            <h2 className="mt-6 text-4xl font-semibold tracking-[-0.05em] text-balance sm:text-5xl">
              {region.data.heading}
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-slate-300">
              {region.data.body}
            </p>
            <div className="mt-8">
              <ActionLink {...region.data.cta} />
            </div>
          </div>
        </RegionBoundary>
      );

    default: {
      const exhaustive: never = region;
      return exhaustive;
    }
  }
}
