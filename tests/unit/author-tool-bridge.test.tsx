import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthorToolBridge } from "@/components/webmcp/AuthorToolBridge";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AuthorToolBridge", () => {
  it("registers an authenticated session tool and aborts it on unmount", async () => {
    const registerTool = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ ok: true, role: "author", capability: "draft-only" }),
    );
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { registerTool },
    });

    const view = render(<AuthorToolBridge displayName="Demo Author" />);

    expect(await screen.findByText("11 author tools active")).toBeInTheDocument();
    expect(registerTool).toHaveBeenCalledTimes(11);
    const sessionCall = registerTool.mock.calls.find(
      ([tool]) => tool.name === "get_author_session",
    );
    expect(sessionCall).toBeDefined();
    const [tool] = sessionCall!;
    expect(tool).toMatchObject({
      name: "get_author_session",
      annotations: { readOnlyHint: true },
    });

    await expect(tool.execute({}, {})).resolves.toMatchObject({
      ok: true,
      role: "author",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/webmcp/author-probe",
      expect.objectContaining({ method: "POST", credentials: "same-origin" }),
    );

    const registrationSignals = registerTool.mock.calls.map(
      ([, registration]) => registration.signal,
    );
    view.unmount();
    await waitFor(() => {
      for (const signal of registrationSignals) expect(signal.aborted).toBe(true);
    });
  });

  it("aborts a partially registered catalog when one tool fails", async () => {
    const registrations: AbortSignal[] = [];
    const registerTool = vi.fn().mockImplementation(
      (tool: { name: string }, options: { signal: AbortSignal }) => {
        registrations.push(options.signal);
        return tool.name === "edit_content"
          ? Promise.reject(new Error("unsupported schema"))
          : Promise.resolve();
      },
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { registerTool },
    });

    render(<AuthorToolBridge displayName="Demo Author" />);

    expect(await screen.findByText("Tool registration failed")).toBeInTheDocument();
    expect(registrations).toHaveLength(11);
    expect(registrations.every((signal) => signal.aborted)).toBe(true);
  });

  it("does not crash when the browser lacks WebMCP", async () => {
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: undefined,
    });

    render(<AuthorToolBridge displayName="Demo Author" />);

    expect(await screen.findByText("Site tools unavailable")).toBeInTheDocument();
  });
});
