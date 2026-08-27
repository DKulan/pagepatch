"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RestoreButton({ changesetId }: { changesetId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function prepareRestore() {
    setPending(true);
    setError("");

    try {
      const response = await fetch(`/api/changesets/${changesetId}/restore`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = (await response.json()) as {
        ok: boolean;
        next_url?: string;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !result.ok || !result.next_url) {
        throw new Error(
          result.error?.message ?? result.error?.code ?? "Restore failed",
        );
      }

      router.push(result.next_url);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Restore failed");
      setPending(false);
    }
  }

  return (
    <div>
      <button
        className="mt-3 inline-flex rounded-full border border-violet-300/30 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-300/10 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-violet-300"
        disabled={pending}
        onClick={prepareRestore}
        type="button"
      >
        {pending ? "Preparing restore…" : "Prepare restore draft"}
      </button>
      <p aria-live="polite" className="mt-1 text-xs text-rose-300">
        {error}
      </p>
    </div>
  );
}
