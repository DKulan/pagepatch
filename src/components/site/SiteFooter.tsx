import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-[#f4f7f4] px-6 py-10 text-slate-600 sm:px-10 lg:px-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <Link
          className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
          href="/"
        >
          <span className="grid size-8 place-items-center rounded-full bg-[#102119] font-mono text-xs font-bold text-emerald-300">
            P
          </span>
          <span className="text-sm font-semibold tracking-[0.14em] text-slate-950 uppercase">
            PagePatch
          </span>
        </Link>
        <p className="max-w-xl text-sm leading-6">
          Product context that stays attached—from first signal to final ship.
        </p>
        <p className="font-mono text-xs tracking-[0.12em] uppercase">© 2026 PagePatch</p>
      </div>
    </footer>
  );
}
