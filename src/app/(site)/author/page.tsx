import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { logoutAction } from "@/app/login/actions";
import { AuthorizationError } from "@/lib/auth/authorization-error";
import { requireAuthor } from "@/lib/auth/viewer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Author workspace",
  robots: { index: false, follow: false },
};

export default async function AuthorPage() {
  let author: Awaited<ReturnType<typeof requireAuthor>>;

  try {
    author = await requireAuthor();
  } catch (error) {
    if (
      error instanceof AuthorizationError &&
      error.code === "UNAUTHENTICATED"
    ) {
      redirect("/login?next=/author");
    }
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }

  return (
    <main className="min-h-screen bg-[#07110d] px-6 pt-40 pb-24 text-white sm:px-10 sm:pt-48 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-8 border-b border-white/10 pb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
              Verified author session
            </p>
            <h1 className="mt-5 text-5xl font-semibold tracking-[-0.055em] sm:text-6xl">
              Welcome, {author.displayName}.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
              Site tools can inspect published regions and—once a changeset is
              created—stage drafts. Publishing will remain a separate visible
              decision.
            </p>
          </div>
          <form action={logoutAction}>
            <button
              className="h-11 rounded-full border border-white/15 px-5 text-sm font-semibold hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
              type="submit"
            >
              Sign out
            </button>
          </form>
        </div>

        <section className="grid gap-5 py-10 md:grid-cols-3" aria-label="Author status">
          {[
            ["Role", "Author", "Rechecked by every server endpoint"],
            ["Mutation mode", "Draft only", "No tool can publish content"],
            ["Preview", "Private", "Requires this authenticated session"],
          ].map(([label, value, note]) => (
            <article className="rounded-3xl border border-white/10 bg-white/[0.045] p-6" key={label}>
              <p className="font-mono text-[10px] tracking-[0.18em] text-slate-500 uppercase">
                {label}
              </p>
              <p className="mt-4 text-2xl font-semibold tracking-[-0.03em]">{value}</p>
              <p className="mt-2 text-sm leading-6 text-slate-400">{note}</p>
            </article>
          ))}
        </section>

        <section className="rounded-[2rem] border border-dashed border-white/15 px-7 py-12 text-center">
          <p className="font-mono text-xs tracking-[0.18em] text-emerald-300 uppercase">
            Changesets
          </p>
          <h2 className="mt-4 text-2xl font-semibold">No drafts yet</h2>
          <p className="mx-auto mt-3 max-w-xl leading-7 text-slate-400">
            The authenticated tool bridge is active. The next vertical slice
            connects it to persisted structured text changesets.
          </p>
        </section>
      </div>
    </main>
  );
}
