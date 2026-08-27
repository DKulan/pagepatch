"use client";

import { useEffect, useState } from "react";

type ProbeStatus = "checking" | "registered" | "unsupported" | "error";

const STATUS_COPY: Record<ProbeStatus, string> = {
  checking: "Checking this browser…",
  registered: "WebMCP probe registered",
  unsupported: "WebMCP is not available in this browser",
  error: "WebMCP was detected, but registration failed",
};

export function WebMcpProbe() {
  const [status, setStatus] = useState<ProbeStatus>("checking");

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

    const registrations = [
      modelContext.registerTool(
        {
          name: "get_pagepatch_probe",
          title: "Check PagePatch WebMCP support",
          description:
            "Confirm that this PagePatch page can expose a read-only WebMCP site tool.",
          inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: true,
            untrustedContentHint: false,
          },
          execute: async (_input, options) => {
            options?.signal?.throwIfAborted();

            return {
              ok: true,
              pageTitle: document.title,
              transport: "structured-json",
            };
          },
        },
        { signal: lifecycle.signal },
      ),
      modelContext.registerTool(
        {
          name: "probe_image_handoff",
          title: "Probe an attached image handoff",
          description:
            "Report what site-readable reference, if any, ChatGPT can provide for an image pasted into chat. This probe never fetches or stores the image.",
          inputSchema: {
            type: "object",
            properties: {
              source_reference: {
                type: "string",
                maxLength: 2048,
                description:
                  "A URL or attachment reference for the pasted chat image.",
              },
            },
            required: ["source_reference"],
            additionalProperties: false,
          },
          annotations: {
            readOnlyHint: true,
            untrustedContentHint: true,
          },
          execute: async (input, options) => {
            options?.signal?.throwIfAborted();
            const sourceReference = input.source_reference;

            if (typeof sourceReference !== "string") {
              throw new TypeError("source_reference must be a string");
            }

            let referenceKind = "opaque";
            try {
              const url = new URL(sourceReference);
              referenceKind = url.protocol.replace(":", "") || "opaque";
            } catch {
              // Attachment IDs and sandbox paths are intentionally classified as opaque.
            }

            return {
              received: true,
              referenceKind,
              siteReadableCandidate: referenceKind === "https",
              persisted: false,
            };
          },
        },
        { signal: lifecycle.signal },
      ),
    ];

    void Promise.all(registrations)
      .then(() => {
        if (active) setStatus("registered");
      })
      .catch((error: unknown) => {
        if (!active || lifecycle.signal.aborted) return;
        console.error("WebMCP probe registration failed", error);
        setStatus("error");
      });

    return () => {
      active = false;
      lifecycle.abort();
    };
  }, []);

  const isReady = status === "registered";

  return (
    <aside
      aria-live="polite"
      className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/20 backdrop-blur"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`size-2.5 rounded-full ${
            isReady
              ? "bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.8)]"
              : status === "error"
                ? "bg-rose-400"
                : "bg-amber-300"
          }`}
        />
        <p
          className="text-sm font-medium text-white"
          data-testid="webmcp-status"
        >
          {STATUS_COPY[status]}
        </p>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        The probe exposes two harmless read-only tools, including an attachment
        handoff check. Content mutation tools will only be registered for an
        authenticated author.
      </p>
    </aside>
  );
}
