type WebMcpJsonSchema = Record<string, unknown>;

type WebMcpToolAnnotations = {
  readOnlyHint?: boolean;
  untrustedContentHint?: boolean;
};

type WebMcpToolExecuteOptions = {
  signal?: AbortSignal;
};

type WebMcpTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema?: WebMcpJsonSchema;
  annotations?: WebMcpToolAnnotations;
  execute: (
    input: Record<string, unknown>,
    options?: WebMcpToolExecuteOptions,
  ) => unknown | Promise<unknown>;
};

type WebMcpRegisteredTool = Omit<WebMcpTool, "execute">;

type WebMcpModelContext = {
  registerTool: (
    tool: WebMcpTool,
    options?: { signal?: AbortSignal },
  ) => Promise<void>;
  getTools?: () => Promise<WebMcpRegisteredTool[]>;
};

declare global {
  interface Document {
    readonly modelContext?: WebMcpModelContext;
  }
}

export {};
