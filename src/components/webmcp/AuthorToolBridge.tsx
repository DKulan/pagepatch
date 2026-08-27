"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AUTHOR_TOOL_DEFINITIONS } from "@/lib/webmcp/tool-definitions";

type BridgeStatus = "registering" | "ready" | "unsupported" | "error";

type ToolResult = {
  ok: boolean;
  error?: { code?: string; message?: string };
  [key: string]: unknown;
};

async function callAuthorTool(
  endpoint: string,
  input: Record<string, unknown>,
  signal?: AbortSignal,
) {
  const response = await fetch(endpoint, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  const result = (await response.json()) as ToolResult;

  if (!response.ok || !result.ok) {
    const code = result.error?.code ?? `HTTP_${response.status}`;
    throw new Error(
      result.error?.message ? `${code}: ${result.error.message}` : code,
    );
  }

  return result;
}

export function AuthorToolBridge({ displayName }: { displayName: string }) {
  const router = useRouter();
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
    const registrations = AUTHOR_TOOL_DEFINITIONS.map((definition) =>
      modelContext.registerTool(
        {
          name: definition.name,
          title: definition.title,
          description: definition.description,
          inputSchema: definition.inputSchema,
          annotations: {
            readOnlyHint: definition.readOnly,
            untrustedContentHint: definition.untrustedContent,
          },
          execute: async (input, options) => {
            const result = await callAuthorTool(
              definition.endpoint,
              input,
              options?.signal,
            );
            if (definition.refreshAfter) router.refresh();
            return result;
          },
        },
        { signal: lifecycle.signal },
      ),
    );

    void Promise.all(registrations)
      .then(() => {
        if (active) setStatus("ready");
      })
      .catch((error: unknown) => {
        if (!active || lifecycle.signal.aborted) return;
        console.error("Author WebMCP registration failed", error);
        lifecycle.abort(error);
        setStatus("error");
      });

    return () => {
      active = false;
      lifecycle.abort();
    };
  }, [router]);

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
          ? `${AUTHOR_TOOL_DEFINITIONS.length} author tools active`
          : status === "unsupported"
            ? "Site tools unavailable"
            : status === "error"
              ? "Tool registration failed"
              : "Registering site tools"}
      </span>
    </aside>
  );
}
