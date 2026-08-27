import type { Metadata } from "next";
import Link from "next/link";

import { logoutAction } from "@/app/login/actions";
import { LoginForm } from "@/components/auth/LoginForm";
import { getViewer } from "@/lib/auth/viewer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Author access",
  description: "Sign in to stage and review PagePatch content changes.",
};

export default async function LoginPage(props: PageProps<"/login">) {
  const searchParams = await props.searchParams;
  const nextPath = typeof searchParams.next === "string" ? searchParams.next : undefined;
  const viewer = await getViewer();

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#07110d] px-6 py-16 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_20%,rgba(70,211,151,0.15),transparent_30%),radial-gradient(circle_at_82%_75%,rgba(126,103,247,0.16),transparent_34%)]" />
      <div className="relative w-full max-w-md rounded-[2rem] border border-white/10 bg-white/[0.05] p-8 shadow-2xl shadow-black/25 backdrop-blur sm:p-10">
        <Link
          aria-label="PagePatch home"
          className="mx-auto grid size-11 place-items-center rounded-full bg-emerald-300 font-mono font-bold text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
          href="/"
        >
          P
        </Link>
        <p className="mt-7 text-center font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
          Author access
        </p>

        {viewer ? (
          <div className="text-center">
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.04em]">
              Already signed in.
            </h1>
            <p className="mt-4 leading-7 text-slate-300">
              {viewer.displayName} has the <strong>{viewer.role}</strong> role.
            </p>
            {viewer.role === "author" ? (
              <Link
                className="mt-7 flex h-12 items-center justify-center rounded-full bg-emerald-300 px-5 text-sm font-semibold text-emerald-950 hover:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
                href="/author"
              >
                Open author workspace
              </Link>
            ) : null}
            <form action={logoutAction}>
              <button
                className="mt-3 h-12 w-full rounded-full border border-white/15 px-5 text-sm font-semibold hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                type="submit"
              >
                Sign out to switch account
              </button>
            </form>
          </div>
        ) : (
          <>
            <h1 className="mt-4 text-center text-4xl font-semibold tracking-[-0.045em]">
              Your site. Your session.
            </h1>
            <p className="mt-4 text-center leading-7 text-slate-300">
              Sign in directly here. PagePatch exposes author tools only after
              the server verifies this browser session and role.
            </p>
            <LoginForm nextPath={nextPath} />
          </>
        )}
      </div>
    </main>
  );
}
