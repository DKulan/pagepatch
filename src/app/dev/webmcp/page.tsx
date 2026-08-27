import { notFound } from "next/navigation";

import { WebMcpProbe } from "@/components/webmcp/WebMcpProbe";

export default function WebMcpDevelopmentProbe() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="grid min-h-screen place-items-center bg-[#07110d] px-6 text-white">
      <div className="w-full max-w-xl">
        <p className="mb-4 font-mono text-xs tracking-[0.2em] text-emerald-300 uppercase">
          Development only
        </p>
        <h1 className="mb-8 text-4xl font-semibold tracking-[-0.04em]">
          WebMCP compatibility probe
        </h1>
        <WebMcpProbe />
      </div>
    </main>
  );
}
