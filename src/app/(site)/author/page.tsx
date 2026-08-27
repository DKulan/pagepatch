import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { logoutAction } from "@/app/login/actions";
import { RestoreButton } from "@/components/author/RestoreButton";
import { AuthorizationError } from "@/lib/auth/authorization-error";
import { requireAuthor } from "@/lib/auth/viewer";
import { listAuthorAuditEvents } from "@/lib/changesets/publication";
import { listAuthorChangesets } from "@/lib/changesets/service";
import type { Json } from "@/types/database";

function validationIssueCount(value: Json | null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return 0;
  if (typeof value.issue_count === "number") return value.issue_count;
  return Array.isArray(value.issues) ? value.issues.length : 0;
}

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

  const [changesets, auditEvents] = await Promise.all([
    listAuthorChangesets(author.id),
    listAuthorAuditEvents(author.id),
  ]);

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
              <p className="font-mono text-[10px] tracking-[0.18em] text-slate-300 uppercase">
                {label}
              </p>
              <p className="mt-4 text-2xl font-semibold tracking-[-0.03em]">{value}</p>
              <p className="mt-2 text-sm leading-6 text-slate-400">{note}</p>
            </article>
          ))}
        </section>

        <section aria-labelledby="changesets-heading" className="mt-3">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs tracking-[0.18em] text-emerald-300 uppercase">
                Changesets
              </p>
              <h2 className="mt-3 text-2xl font-semibold" id="changesets-heading">
                Draft activity
              </h2>
            </div>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">
              {changesets.length} total
            </span>
          </div>

          {changesets.length === 0 ? (
            <div className="rounded-[2rem] border border-dashed border-white/15 px-7 py-12 text-center">
              <h3 className="text-2xl font-semibold">No drafts yet</h3>
              <p className="mx-auto mt-3 max-w-xl leading-7 text-slate-400">
                Ask your agent to create a changeset. Drafts appear here while
                the live website remains untouched.
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {changesets.map((changeset) => (
                <article
                  className="grid gap-5 rounded-3xl border border-white/10 bg-white/[0.045] p-6 sm:grid-cols-[1fr_auto] sm:items-center"
                  key={changeset.id}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-xl font-semibold tracking-[-0.025em]">
                        {changeset.title}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-1 font-mono text-[10px] tracking-[0.14em] uppercase ${
                          changeset.status === "published"
                            ? "bg-emerald-300/10 text-emerald-200"
                            : changeset.status === "rejected"
                              ? "bg-rose-300/10 text-rose-200"
                              : "bg-amber-300/10 text-amber-200"
                        }`}
                      >
                        {changeset.status}
                      </span>
                    </div>
                    {changeset.summary ? (
                      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
                        {changeset.summary}
                      </p>
                    ) : null}
                    {validationIssueCount(changeset.validation_result) > 0 ? (
                      <p className="mt-2 text-xs font-medium text-amber-200">
                        {validationIssueCount(changeset.validation_result)} validation issues need attention
                      </p>
                    ) : null}
                    {changeset.restores_changeset_id ? (
                      <p className="mt-2 text-xs text-violet-200">
                        Restores publication {changeset.restores_changeset_id.slice(0, 8)}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-sm font-medium text-white">
                      {changeset.itemCount} {changeset.itemCount === 1 ? "region" : "regions"}
                    </p>
                    <time
                      className="mt-1 block text-xs text-slate-300"
                      dateTime={
                        changeset.published_at ??
                        changeset.rejected_at ??
                        changeset.updated_at
                      }
                    >
                      {changeset.status === "published"
                        ? "Published"
                        : changeset.status === "rejected"
                          ? "Rejected"
                          : "Updated"}{" "}
                      {new Intl.DateTimeFormat("en", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(
                        new Date(
                          changeset.published_at ??
                            changeset.rejected_at ??
                            changeset.updated_at,
                        ),
                      )}
                    </time>
                    {changeset.status === "ready" ? (
                      <Link
                        className="mt-3 inline-flex rounded-full border border-emerald-300/30 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-300/10 focus-visible:outline-2 focus-visible:outline-emerald-300"
                        href={`/preview/${changeset.id}`}
                      >
                        Open exact preview →
                      </Link>
                    ) : changeset.status === "published" ? (
                      <>
                        <Link
                          className="mt-3 inline-flex rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white"
                          href={`/preview/${changeset.id}`}
                        >
                          View receipt →
                        </Link>
                        <RestoreButton changesetId={changeset.id} />
                      </>
                    ) : changeset.status === "rejected" ? (
                      <Link
                        className="mt-3 inline-flex rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white"
                        href={`/preview/${changeset.id}`}
                      >
                        View rejection receipt →
                      </Link>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="audit-heading" className="mt-12 border-t border-white/10 pt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs tracking-[0.18em] text-violet-300 uppercase">
                Immutable history
              </p>
              <h2 className="mt-3 text-2xl font-semibold" id="audit-heading">
                Audit events
              </h2>
            </div>
            <span className="text-xs text-slate-300">{auditEvents.length} recorded</span>
          </div>

          {auditEvents.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-white/10 p-6 text-sm text-slate-300">
              Publication, rejection, and restore events appear here.
            </p>
          ) : (
            <ol className="mt-5 divide-y divide-white/10 border-y border-white/10">
              {auditEvents.map((event) => (
                <li className="grid gap-2 py-4 sm:grid-cols-[1fr_auto] sm:items-center" key={event.id}>
                  <div>
                    <p className="text-sm font-medium text-white">
                      {event.event_type.replaceAll(".", " · ").replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-slate-300">
                      changeset {event.changeset_id.slice(0, 8)}
                    </p>
                  </div>
                  <time className="text-xs text-slate-300" dateTime={event.created_at}>
                    {new Intl.DateTimeFormat("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(event.created_at))}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  );
}
