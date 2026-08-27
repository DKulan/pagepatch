import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WebMcpProbe } from "@/components/webmcp/WebMcpProbe";

describe("WebMcpProbe", () => {
  it("reports unsupported browsers without registering a tool", async () => {
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: undefined,
    });

    render(<WebMcpProbe />);

    expect(
      await screen.findByText("WebMCP is not available in this browser"),
    ).toBeInTheDocument();
  });

  it("registers a read-only probe and unregisters it on cleanup", async () => {
    const registerTool = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { registerTool },
    });

    const view = render(<WebMcpProbe />);

    expect(await screen.findByText("WebMCP probe registered")).toBeInTheDocument();
    expect(registerTool).toHaveBeenCalledTimes(2);

    const probeCall = registerTool.mock.calls.find(
      ([tool]) => tool.name === "get_pagepatch_probe",
    );
    const imageCall = registerTool.mock.calls.find(
      ([tool]) => tool.name === "probe_image_handoff",
    );
    expect(probeCall).toBeDefined();
    expect(imageCall).toBeDefined();

    const [probeTool, probeOptions] = probeCall!;
    expect(probeTool).toMatchObject({
      name: "get_pagepatch_probe",
      annotations: { readOnlyHint: true, untrustedContentHint: false },
    });
    expect(probeOptions.signal.aborted).toBe(false);

    // ChatGPT's current site-tools runtime may invoke execute with no options
    // or with an empty options object instead of providing a signal.
    const executionWithoutOptions = await probeTool.execute({});
    const executionWithEmptyOptions = await probeTool.execute({}, {});
    expect(executionWithoutOptions).toMatchObject({
      ok: true,
      transport: "structured-json",
    });
    expect(executionWithEmptyOptions).toMatchObject({
      ok: true,
      transport: "structured-json",
    });
    await expect(
      probeTool.execute({}, { signal: AbortSignal.abort("cancelled") }),
    ).rejects.toBe("cancelled");

    const [imageTool, imageOptions] = imageCall!;
    const imageResult = await imageTool.execute({
      source_reference: "sandbox:/mnt/data/launch.png",
    });
    expect(imageResult).toMatchObject({
      received: true,
      referenceKind: "sandbox",
      siteReadableCandidate: false,
      persisted: false,
    });

    view.unmount();
    await waitFor(() => {
      expect(probeOptions.signal.aborted).toBe(true);
      expect(imageOptions.signal.aborted).toBe(true);
    });
  });
});
