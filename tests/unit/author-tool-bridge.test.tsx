import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthorToolBridge } from "@/components/webmcp/AuthorToolBridge";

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

    expect(await screen.findByText("Author tool active")).toBeInTheDocument();
    expect(registerTool).toHaveBeenCalledOnce();
    const [tool, registration] = registerTool.mock.calls[0];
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

    view.unmount();
    await waitFor(() => expect(registration.signal.aborted).toBe(true));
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
