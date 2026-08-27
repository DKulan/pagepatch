"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DecisionControls({
  changesetId,
  expectedDraftVersion,
  manifestHash,
}: {
  changesetId: string;
  expectedDraftVersion: number;
  manifestHash: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState("");

  async function decide(decision: "approve" | "reject") {
    setPending(decision);
    setError("");

    try {
      const response = await fetch(
        `/api/changesets/${changesetId}/${decision}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            decision === "approve"
              ? {
                  expected_draft_version: expectedDraftVersion,
                  manifest_hash: manifestHash,
                }
              : { expected_draft_version: expectedDraftVersion },
          ),
        },
      );
      const result = (await response.json()) as {
        ok: boolean;
        error?: { code?: string; message?: string };
      };

      if (!response.ok || !result.ok) {
        throw new Error(
          result.error?.message ?? result.error?.code ?? "Decision failed",
        );
      }

      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Decision failed");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="border-t border-white/10 bg-[#0b1913] px-5 py-5 text-white sm:px-8">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-[10px] tracking-[0.16em] text-emerald-300 uppercase">
            Human publication boundary
          </p>
          <p className="mt-1 text-sm text-slate-300">
            The agent cannot make either decision. Approval publishes every
            validated region together.
          </p>
          <p aria-live="polite" className="mt-1 min-h-5 text-xs text-rose-300">
            {error}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            className="h-11 rounded-full border border-white/15 px-5 text-sm font-semibold text-white hover:bg-white/[0.06] disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            disabled={pending !== null}
            onClick={() => decide("reject")}
            type="button"
          >
            {pending === "reject" ? "Rejecting…" : "Reject draft"}
          </button>
          <button
            className="h-11 rounded-full bg-emerald-300 px-6 text-sm font-semibold text-emerald-950 hover:bg-emerald-200 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
            disabled={pending !== null}
            onClick={() => decide("approve")}
            type="button"
          >
            {pending === "approve" ? "Publishing…" : "Approve & publish"}
          </button>
        </div>
      </div>
    </section>
  );
}
