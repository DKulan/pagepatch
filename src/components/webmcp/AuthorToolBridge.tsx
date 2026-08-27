"use client";

import { useEffect, useState } from "react";

type BridgeStatus = "registering" | "ready" | "unsupported" | "error";

async function callAuthorProbe(signal?: AbortSignal) {
  const response = await fetch("/api/webmcp/author-probe", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal,
  });
  const result = (await response.json()) as {
    ok: boolean;
    error?: { code?: string; message?: string };
  };

  if (!response.ok || !result.ok) {
    throw new Error(result.error?.code ?? `HTTP_${response.status}`);
  }

  return result;
}

export function AuthorToolBridge({ displayName }: { displayName: string }) {
  const [status, setStatus] = useState<BridgeStatus>("registering");

  useEffect(() => {
    const modelContext = document.modelContext;
    let active = true;

    if (typeof modelContext?.registerTool !== "function") {
      queueMicrotask(() => {
        if (active) setStatus("unsupported");
      });

      return () => {
        active = false;
      };
    }

    const lifecycle = new AbortController();

    void modelContext
      .registerTool(
        {
          name: "get_author_session",
          title: "Check PagePatch author access",
          description:
            "Verify that the current PagePatch browser session has the author role. This tool reads access state and never changes content.",
          inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: true,
            untrustedContentHint: false,
          },
          execute: async (_input, options) =>
            callAuthorProbe(options?.signal),
        },
        { signal: lifecycle.signal },
      )
      .then(() => {
        if (active) setStatus("ready");
      })
      .catch((error: unknown) => {
        if (!active || lifecycle.signal.aborted) return;
        console.error("Author WebMCP registration failed", error);
        setStatus("error");
      });

    return () => {
      active = false;
      lifecycle.abort();
    };
  }, []);

  return (
    <aside
      aria-live="polite"
      className="fixed bottom-5 left-5 z-50 hidden items-center gap-3 rounded-full border border-white/10 bg-[#0a1812]/90 px-4 py-2.5 text-xs text-white shadow-2xl backdrop-blur sm:flex"
      data-testid="author-tool-status"
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${
          status === "ready"
            ? "bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.8)]"
            : status === "error"
              ? "bg-rose-300"
              : "bg-amber-300"
        }`}
      />
      <span className="font-medium">{displayName}</span>
      <span className="text-slate-400">
        {status === "ready"
          ? "Author tool active"
          : status === "unsupported"
            ? "Site tools unavailable"
            : status === "error"
              ? "Tool registration failed"
              : "Registering site tool"}
      </span>
    </aside>
  );
}
