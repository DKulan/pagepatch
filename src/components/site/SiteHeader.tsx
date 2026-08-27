import Link from "next/link";

import type { Viewer } from "@/lib/auth/viewer";
import type { PublishedNavigationItem } from "@/lib/content/repository";

function routeForSlug(slug: PublishedNavigationItem["slug"]) {
  return slug === "home" ? "/" : `/${slug}`;
}

export function SiteHeader({
  navigation,
  viewer,
}: {
  navigation: PublishedNavigationItem[];
  viewer: Viewer | null;
}) {
  const accessHref = viewer?.role === "author" ? "/author" : "/login";
  const accessLabel =
    viewer?.role === "author"
      ? "Author workspace"
      : viewer
        ? "Visitor session"
        : "Author access";

  return (
    <header className="absolute inset-x-0 top-0 z-20 px-5 py-5 sm:px-8 lg:px-12">
      <div className="mx-auto flex max-w-7xl items-center justify-between rounded-full border border-white/10 bg-[#08140f]/75 px-4 py-3 shadow-xl shadow-black/10 backdrop-blur-xl sm:px-5">
        <Link
          aria-label="PagePatch home"
          className="flex items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
          href="/"
        >
          <span className="grid size-9 place-items-center rounded-full bg-emerald-300 font-mono text-sm font-bold text-emerald-950">
            P
          </span>
          <span className="text-sm font-semibold tracking-[0.16em] text-white uppercase">
            PagePatch
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {navigation.map((item) => (
            <Link
              className="rounded-full px-4 py-2 text-sm text-slate-300 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
              href={routeForSlug(item.slug)}
              key={item.slug}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <details className="group relative md:hidden">
            <summary className="cursor-pointer list-none rounded-full border border-white/15 px-3 py-2 text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300">
              Menu
            </summary>
            <nav
              aria-label="Mobile primary"
              className="absolute top-12 right-0 grid min-w-40 gap-1 rounded-2xl border border-white/12 bg-[#0b1a13] p-2 shadow-2xl"
            >
              {navigation.map((item) => (
                <Link
                  className="rounded-xl px-4 py-2 text-sm text-slate-200 hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-emerald-300"
                  href={routeForSlug(item.slug)}
                  key={item.slug}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>

          <Link
            className="flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-xs font-medium text-white transition hover:border-emerald-300/50 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 sm:px-4 sm:text-sm"
            href={accessHref}
          >
            {viewer?.role === "author" ? (
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-300" />
            ) : null}
            {accessLabel}
          </Link>
        </div>
      </div>
    </header>
  );
}
