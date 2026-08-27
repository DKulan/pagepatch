"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { DecisionControls } from "@/components/author/DecisionControls";
import type {
  ChangesetReview,
  FieldDiff,
} from "@/lib/changesets/review-contracts";
import type { PageSlug } from "@/lib/content/contracts";

type Device = "desktop" | "mobile";

function displayPage(page: PageSlug) {
  if (page === "home") return "Home";
  if (page === "faq") return "FAQ";
  return "Pricing";
}

function DiffValue({ value }: { value: unknown }) {
  if (typeof value === "string") {
    return <p className="whitespace-pre-wrap">{value}</p>;
  }

  return (
    <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-5">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function FieldComparison({ diff }: { diff: FieldDiff }) {
  return (
    <div className="grid gap-3 border-t border-slate-200 py-5 first:border-t-0 md:grid-cols-2">
      <div>
        <p className="mb-2 font-mono text-[10px] tracking-[0.14em] text-rose-600 uppercase">
          Before · {diff.field}
        </p>
        <div className="rounded-xl bg-rose-50 p-4 text-sm leading-6 text-slate-700">
          <DiffValue value={diff.before} />
        </div>
      </div>
      <div>
        <p className="mb-2 font-mono text-[10px] tracking-[0.14em] text-emerald-700 uppercase">
          Draft · {diff.field}
        </p>
        <div className="rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-slate-700">
          <DiffValue value={diff.after} />
        </div>
      </div>
    </div>
  );
}

export function PreviewWorkspace({ review }: { review: ChangesetReview }) {
  const [selectedPage, setSelectedPage] = useState<PageSlug>(
    review.pages[0] ?? "home",
  );
  const [device, setDevice] = useState<Device>("desktop");
  const selectedDiffs = useMemo(
    () => review.diffs.filter((diff) => diff.page === selectedPage),
    [review.diffs, selectedPage],
  );
  const statusLabel =
    review.status === "ready"
      ? "Validated draft"
      : review.status === "published"
        ? "Published receipt"
        : "Rejected receipt";

  return (
    <main className="min-h-screen bg-[#eef2ef] text-slate-950">
      <header className="border-b border-white/10 bg-[#07110d] px-5 py-6 text-white sm:px-8">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-emerald-300"
                href="/author"
              >
                ← Author workspace
              </Link>
              <span className="rounded-full bg-emerald-300/10 px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] text-emerald-300 uppercase">
                {statusLabel}
              </span>
            </div>
            <h1 className="mt-5 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              {review.title}
            </h1>
            {review.summary ? (
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400">
                {review.summary}
              </p>
            ) : null}
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs lg:text-right">
            <div>
              <dt className="font-mono tracking-[0.12em] text-slate-500 uppercase">Regions</dt>
              <dd className="mt-1 text-white">
                {review.validation?.changed_region_count ?? review.diffs.length}
              </dd>
            </div>
            <div>
              <dt className="font-mono tracking-[0.12em] text-slate-500 uppercase">Manifest</dt>
              <dd className="mt-1 font-mono text-emerald-300">
                {review.validation
                  ? `${review.validation.manifest_hash.slice(0, 12)}…`
                  : "Not validated"}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      {review.status === "ready" && review.validation ? (
        <DecisionControls
          changesetId={review.id}
          expectedDraftVersion={review.draftVersion}
          manifestHash={review.validation.manifest_hash}
        />
      ) : null}

      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Preview page">
            {review.pages.map((page) => (
              <button
                aria-selected={selectedPage === page}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                  selectedPage === page
                    ? "bg-[#102119] text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-950"
                }`}
                key={page}
                onClick={() => setSelectedPage(page)}
                role="tab"
                type="button"
              >
                {displayPage(page)}
              </button>
            ))}
          </div>
          {review.status === "ready" ? (
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1" aria-label="Preview device">
              {(["desktop", "mobile"] as const).map((option) => (
                <button
                  aria-pressed={device === option}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                    device === option ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"
                  }`}
                  key={option}
                  onClick={() => setDevice(option)}
                  type="button"
                >
                  {option}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {review.status === "ready" ? (
          <section aria-label={`${displayPage(selectedPage)} ${device} exact preview`} className="mt-6">
            <div
              className="mx-auto max-w-full overflow-hidden rounded-[1.75rem] border border-slate-300 bg-white shadow-[0_30px_90px_rgba(15,23,42,0.16)]"
              style={{ width: device === "mobile" ? 390 : "100%" }}
            >
              <div className="flex h-9 items-center gap-2 border-b border-slate-200 bg-slate-100 px-4">
                <span className="size-2.5 rounded-full bg-rose-300" />
                <span className="size-2.5 rounded-full bg-amber-300" />
                <span className="size-2.5 rounded-full bg-emerald-300" />
                <span className="ml-2 truncate font-mono text-[10px] text-slate-400">
                  Private preview · {displayPage(selectedPage)}
                </span>
              </div>
              <iframe
                className="h-[760px] w-full bg-white"
                key={`${selectedPage}-${device}`}
                sandbox="allow-same-origin allow-scripts"
                src={`/preview/${review.id}/render/${selectedPage}`}
                title={`${displayPage(selectedPage)} ${device} exact preview`}
              />
            </div>
          </section>
        ) : (
          <section className={`mt-6 rounded-3xl border p-7 ${
            review.status === "published"
              ? "border-emerald-200 bg-emerald-50"
              : "border-rose-200 bg-rose-50"
          }`}>
            <p className="font-mono text-[10px] tracking-[0.16em] text-slate-500 uppercase">
              Immutable decision receipt
            </p>
            <h2 className="mt-3 text-2xl font-semibold">
              {review.status === "published"
                ? "Published atomically"
                : "Rejected without changing live content"}
            </h2>
            <p className="mt-2 max-w-3xl leading-7 text-slate-600">
              {review.status === "published"
                ? "Every validated region advanced together. The structured diff below remains as the publication record."
                : "No published revision pointer moved. The rejected proposal remains visible below for audit context."}
            </p>
          </section>
        )}

        <section aria-labelledby="diff-heading" className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] text-emerald-700 uppercase">
                Structured diff
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em]" id="diff-heading">
                {displayPage(selectedPage)} changes
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
              {selectedDiffs.length} {selectedDiffs.length === 1 ? "region" : "regions"}
            </span>
          </div>

          <div className="mt-5 divide-y divide-slate-200">
            {selectedDiffs.map((diff) => (
              <article className="py-4" key={diff.region_id}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{diff.region_key}</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-500">
                    v{diff.item_version}
                  </span>
                </div>
                {diff.fields.map((field) => (
                  <FieldComparison diff={field} key={field.field} />
                ))}
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
