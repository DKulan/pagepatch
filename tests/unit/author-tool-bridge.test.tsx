import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthorToolBridge } from "@/components/webmcp/AuthorToolBridge";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
const authState = vi.hoisted(() => ({
  callback: null as null | ((event: string) => void),
  unsubscribe: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (callback: (event: string) => void) => {
        authState.callback = callback;
        return { data: { subscription: { unsubscribe: authState.unsubscribe } } };
      },
    },
  }),
}));

afterEach(() => {
  authState.callback = null;
  authState.unsubscribe.mockClear();
  router.refresh.mockClear();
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

    expect(await screen.findByText("12 author tools active")).toBeInTheDocument();
    expect(registerTool).toHaveBeenCalledTimes(12);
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
    expect(
      await screen.findByText("get_author_session · complete"),
    ).toBeInTheDocument();

    const registrationSignals = registerTool.mock.calls.map(
      ([, registration]) => registration.signal,
    );
    view.unmount();
    await waitFor(() => {
      for (const signal of registrationSignals) expect(signal.aborted).toBe(true);
    });
  });

  it("propagates caller cancellation into the in-flight fetch", async () => {
    const registerTool = vi.fn().mockResolvedValue(undefined);
    let fetchSignal: AbortSignal | null | undefined;
    vi.spyOn(globalThis, "fetch").mockImplementation((_input, init) => {
      fetchSignal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        fetchSignal?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    });
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { registerTool },
    });

    render(<AuthorToolBridge displayName="Demo Author" />);
    expect(await screen.findByText("12 author tools active")).toBeInTheDocument();
    const sessionTool = registerTool.mock.calls.find(
      ([tool]) => tool.name === "get_author_session",
    )![0];
    const caller = new AbortController();
    const execution = sessionTool.execute({}, { signal: caller.signal });
    caller.abort();

    await expect(execution).rejects.toThrow("Aborted");
    expect(fetchSignal?.aborted).toBe(true);
  });

  it("aborts an in-flight fetch when the bridge unmounts", async () => {
    const registerTool = vi.fn().mockResolvedValue(undefined);
    let fetchSignal: AbortSignal | null | undefined;
    vi.spyOn(globalThis, "fetch").mockImplementation((_input, init) => {
      fetchSignal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        fetchSignal?.addEventListener(
          "abort",
          () => reject(new DOMException("Unmounted", "AbortError")),
          { once: true },
        );
      });
    });
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { registerTool },
    });

    const view = render(<AuthorToolBridge displayName="Demo Author" />);
    expect(await screen.findByText("12 author tools active")).toBeInTheDocument();
    const sessionTool = registerTool.mock.calls.find(
      ([tool]) => tool.name === "get_author_session",
    )![0];
    const execution = sessionTool.execute({}, {});
    view.unmount();

    await expect(execution).rejects.toThrow("Unmounted");
    expect(fetchSignal?.aborted).toBe(true);
  });

  it("tears down tools immediately when the browser session signs out", async () => {
    const registerTool = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { registerTool },
    });

    render(<AuthorToolBridge displayName="Demo Author" />);
    expect(await screen.findByText("12 author tools active")).toBeInTheDocument();
    act(() => authState.callback?.("SIGNED_OUT"));

    expect(await screen.findByText("Author session ended")).toBeInTheDocument();
    expect(
      registerTool.mock.calls.every(([, registration]) =>
        Boolean(registration.signal.aborted),
      ),
    ).toBe(true);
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
    expect(registrations).toHaveLength(12);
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
