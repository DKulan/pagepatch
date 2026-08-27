"use client";

import Link from "next/link";
import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";

import { createClient } from "@/lib/supabase/client";

type UploadStatus = "idle" | "authorizing" | "uploading" | "processing" | "done" | "error";

type ImageUploadHandoffProps = {
  intentId: string;
  filename?: string | null;
  expiresAt: string;
  altText: string;
  recommendation: {
    aspectRatio: string;
    renditions: Array<{ width: number; height: number }>;
    preferredMime: string;
    maxBytes: number;
  };
};

const SUPPORTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 8 * 1024 * 1024;

export function ImageUploadHandoff({
  intentId,
  filename,
  expiresAt,
  altText,
  recommendation,
}: ImageUploadHandoffProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [message, setMessage] = useState("");
  const [proposalId, setProposalId] = useState("");
  const [warnings, setWarnings] = useState<Array<{ code: string; message: string }>>([]);
  const [dragging, setDragging] = useState(false);

  async function postJson(path: string, body: Record<string, unknown>) {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as {
      ok: boolean;
      error?: { code?: string; message?: string };
      [key: string]: unknown;
    };
    if (!response.ok || !result.ok) {
      throw new Error(result.error?.message ?? result.error?.code ?? "Upload failed");
    }
    return result;
  }

  async function processFile(file: File) {
    if (!SUPPORTED_TYPES.has(file.type)) {
      setStatus("error");
      setMessage("Choose a JPEG, PNG, or WebP raster image.");
      return;
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      setStatus("error");
      setMessage("Image must be between 1 byte and 8 MiB.");
      return;
    }

    try {
      setStatus("authorizing");
      setMessage("Creating a private, path-scoped upload…");
      const authorization = (await postJson(
        `/api/assets/upload-intents/${intentId}/authorize`,
        { filename: file.name || filename || "pasted-image", mime: file.type, bytes: file.size },
      )) as unknown as { path: string; token: string };

      setStatus("uploading");
      setMessage("Uploading directly to private storage…");
      const client = createClient();
      const { error: uploadError } = await client.storage
        .from("pagepatch-assets")
        .uploadToSignedUrl(authorization.path, authorization.token, file, {
          contentType: file.type,
        });
      if (uploadError) throw uploadError;

      setStatus("processing");
      setMessage("Verifying pixels, stripping metadata, and building WebP renditions…");
      const completion = await postJson(
        `/api/assets/upload-intents/${intentId}/complete`,
        {},
      );
      setProposalId(String(completion.proposal_id));
      setWarnings(
        Array.isArray(completion.warnings)
          ? (completion.warnings as Array<{ code: string; message: string }>)
          : [],
      );
      setStatus("done");
      setMessage(
        "Candidate processed privately. Return to ChatGPT and ask it to analyze this proposal.",
      );
    } catch (caught) {
      setStatus("error");
      setMessage(caught instanceof Error ? caught.message : "Upload failed");
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void processFile(file);
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    const file = [...event.clipboardData.files][0];
    if (file) {
      event.preventDefault();
      void processFile(file);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
      <aside className="rounded-3xl border border-white/10 bg-white/[0.045] p-6">
        <p className="font-mono text-[10px] tracking-[0.16em] text-emerald-300 uppercase">
          Current slot policy
        </p>
        <dl className="mt-5 space-y-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-300">Aspect ratio</dt>
            <dd className="font-medium text-white">{recommendation.aspectRatio}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-300">Renditions</dt>
            <dd className="text-right font-medium text-white">
              {recommendation.renditions
                .map((item) => `${item.width}×${item.height}`)
                .join(", ")}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-300">Output</dt>
            <dd className="font-medium text-white">{recommendation.preferredMime}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-300">Master budget</dt>
            <dd className="font-medium text-white">
              {Math.round(recommendation.maxBytes / 1000)} KB
            </dd>
          </div>
        </dl>
        <div className="mt-6 border-t border-white/10 pt-5">
          <p className="font-mono text-[10px] tracking-[0.14em] text-slate-300 uppercase">
            Required alt text
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-300">{altText}</p>
        </div>
        <p className="mt-6 text-xs leading-5 text-slate-300">
          Intent expires {new Intl.DateTimeFormat("en", {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(expiresAt))}.
        </p>
      </aside>

      <div
        className={`grid min-h-80 place-items-center rounded-[2rem] border-2 border-dashed p-8 text-center outline-none transition focus-visible:border-emerald-300 ${
          dragging
            ? "border-emerald-300 bg-emerald-300/[0.08]"
            : "border-white/15 bg-black/10"
        }`}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
        onPaste={onPaste}
        tabIndex={0}
      >
        <div>
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-300/10 text-2xl text-emerald-300">
            ↥
          </span>
          <h2 className="mt-5 text-2xl font-semibold tracking-[-0.03em]">
            Paste or drop the image
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
            Bytes upload directly to private Storage. PagePatch then decodes and
            re-encodes them before any candidate can enter the draft.
          </p>
          <label className="sr-only" htmlFor="image-upload-input">
            Image file
          </label>
          <input
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            data-testid="image-file-input"
            id="image-upload-input"
            disabled={status === "authorizing" || status === "uploading" || status === "processing"}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void processFile(file);
            }}
            ref={inputRef}
            type="file"
          />
          <button
            className="mt-6 rounded-full bg-emerald-300 px-5 py-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-200 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
            disabled={status === "authorizing" || status === "uploading" || status === "processing" || status === "done"}
            onClick={() => inputRef.current?.click()}
            type="button"
          >
            Choose image
          </button>

          <p aria-live="polite" className={`mt-5 text-sm ${status === "error" ? "text-rose-300" : "text-slate-300"}`}>
            {message}
          </p>
          {proposalId ? (
            <div className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.07] p-4">
              <p className="font-mono text-xs text-emerald-300">
                Proposal {proposalId}
              </p>
              {warnings.length > 0 ? (
                <ul className="mt-3 space-y-2 text-left text-xs text-amber-100">
                  {warnings.map((warning) => (
                    <li key={warning.code}>• {warning.message}</li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-3 text-xs text-slate-300">
                Return to ChatGPT for the explicit proceed or cancel decision.
              </p>
              <Link className="mt-2 inline-flex text-sm font-semibold text-white underline decoration-white/30 underline-offset-4" href="/author">
                Return to author workspace
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
