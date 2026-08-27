import Link from "next/link";

export default function LoginPlaceholder() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#07110d] px-6 text-white">
      <div className="w-full max-w-lg rounded-[2rem] border border-white/10 bg-white/[0.05] p-8 text-center sm:p-12">
        <span className="mx-auto grid size-11 place-items-center rounded-full bg-emerald-300 font-mono font-bold text-emerald-950">
          P
        </span>
        <p className="mt-7 font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
          Author access
        </p>
        <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em]">
          Sign-in arrives next.
        </h1>
        <p className="mt-5 leading-7 text-slate-300">
          The public content seam is live. Authenticated author sessions and
          role-aware site tools are the next implementation slice.
        </p>
        <Link
          className="mt-8 inline-flex rounded-full border border-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
          href="/"
        >
          Return home
        </Link>
      </div>
    </main>
  );
}
