import { WebMcpProbe } from "@/components/webmcp/WebMcpProbe";

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#07110d] px-6 py-10 text-white sm:px-10 lg:px-16">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(61,231,160,0.16),transparent_32%),radial-gradient(circle_at_85%_75%,rgba(116,93,255,0.15),transparent_34%)]" />
      <div className="relative mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl flex-col">
        <header className="flex items-center justify-between border-b border-white/10 pb-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-300 font-mono text-sm font-bold text-emerald-950">
              P
            </span>
            <span className="text-sm font-semibold tracking-[0.18em] uppercase">
              PagePatch
            </span>
          </div>
          <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">
            Feasibility probe
          </span>
        </header>

        <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="mb-5 font-mono text-xs tracking-[0.22em] text-emerald-300 uppercase">
              Your website is the CMS
            </p>
            <h1 className="max-w-3xl text-5xl font-semibold tracking-[-0.055em] text-balance sm:text-6xl lg:text-7xl">
              Ship the message,
              <span className="block text-slate-400">not another dashboard.</span>
            </h1>
            <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-300">
              PagePatch lets an authenticated agent stage structured website
              edits, then hands control back to the author for an exact preview
              and one deliberate publish decision.
            </p>
          </div>

          <div className="space-y-4">
            <WebMcpProbe />
            <div className="grid grid-cols-3 gap-3 text-center text-xs text-slate-400">
              {[
                ["01", "Agent drafts"],
                ["02", "Site validates"],
                ["03", "Author ships"],
              ].map(([step, label]) => (
                <div
                  className="rounded-xl border border-white/10 bg-black/10 px-2 py-4"
                  key={step}
                >
                  <span className="block font-mono text-emerald-300">{step}</span>
                  <span className="mt-1 block">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
