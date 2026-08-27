"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { AUTHOR_TOOL_DEFINITIONS } from "@/lib/webmcp/tool-definitions";

type BridgeStatus =
  | "registering"
  | "ready"
  | "unsupported"
  | "unauthorized"
  | "error";

type ToolResult = {
  ok: boolean;
  error?: { code?: string; message?: string };
  [key: string]: unknown;
};

type Activity = {
  tool: string;
  state: "running" | "complete" | "failed";
} | null;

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
  const [activity, setActivity] = useState<Activity>(null);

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
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_OUT" || lifecycle.signal.aborted) return;
      lifecycle.abort("PagePatch author session ended");
      setActivity(null);
      setStatus("unauthorized");
    });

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
            const signal = options?.signal
              ? AbortSignal.any([lifecycle.signal, options.signal])
              : lifecycle.signal;
            if (active) {
              setActivity({ tool: definition.name, state: "running" });
            }

            try {
              const result = await callAuthorTool(
                definition.endpoint,
                input,
                signal,
              );
              if (definition.refreshAfter) router.refresh();
              if (active) {
                setActivity({ tool: definition.name, state: "complete" });
              }
              return result;
            } catch (error) {
              const message = error instanceof Error ? error.message : "";
              if (active) {
                setActivity({ tool: definition.name, state: "failed" });
              }
              if (active && message.startsWith("UNAUTHENTICATED")) {
                lifecycle.abort("PagePatch author session ended");
                setStatus("unauthorized");
              }
              throw error;
            }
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
      subscription.unsubscribe();
      lifecycle.abort("PagePatch tool bridge unmounted");
    };
  }, [router]);

  const statusCopy =
    status === "ready"
      ? `${AUTHOR_TOOL_DEFINITIONS.length} author tools active`
      : status === "unsupported"
        ? "Site tools unavailable"
        : status === "unauthorized"
          ? "Author session ended"
          : status === "error"
            ? "Tool registration failed"
            : "Registering site tools";

  return (
    <aside
      aria-live="polite"
      className="fixed bottom-5 left-5 z-50 hidden max-w-[min(34rem,calc(100vw-2.5rem))] items-center gap-3 rounded-full border border-white/10 bg-[#0a1812]/90 px-4 py-2.5 text-xs text-white shadow-2xl backdrop-blur sm:flex"
      data-testid="author-tool-status"
    >
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${
          status === "ready"
            ? "bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.8)]"
            : status === "error" || status === "unauthorized"
              ? "bg-rose-300"
              : "bg-amber-300"
        }`}
      />
      <span className="shrink-0 font-medium">{displayName}</span>
      <span className="truncate text-slate-400">{statusCopy}</span>
      {activity ? (
        <span
          className={`truncate font-mono text-[10px] ${
            activity.state === "failed"
              ? "text-rose-300"
              : activity.state === "running"
                ? "text-amber-200"
                : "text-emerald-300"
          }`}
          data-testid="author-tool-activity"
        >
          {activity.tool} · {activity.state}
        </span>
      ) : null}
    </aside>
  );
}
