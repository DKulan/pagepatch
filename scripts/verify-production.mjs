import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const port = Number(process.env.PRODUCTION_SMOKE_PORT ?? 3100);
const baseUrl = `http://127.0.0.1:${port}`;
const productionEnv = {
  ...process.env,
  NEXT_PUBLIC_SITE_URL: "https://pagepatch.production-smoke.example",
};

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: productionEnv,
      stdio: "inherit",
      ...options,
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited ${code}`));
    });
  });
}

await run(process.execPath, [nextBin, "build"]);

const logs = [];
const server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  env: productionEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", (chunk) => logs.push(chunk.toString()));
server.stderr.on("data", (chunk) => logs.push(chunk.toString()));

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Server has not bound its port yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!ready) {
    throw new Error(`Production server did not become ready:\n${logs.join("")}`);
  }

  const home = await fetch(`${baseUrl}/`);
  const pricing = await fetch(`${baseUrl}/pricing`);
  const probe = await fetch(`${baseUrl}/dev/webmcp`);
  if (!home.ok || !pricing.ok || probe.status !== 404) {
    throw new Error(
      `Unexpected route status: home=${home.status} pricing=${pricing.status} probe=${probe.status}`,
    );
  }

  const csp = home.headers.get("content-security-policy") ?? "";
  if (!csp.includes("upgrade-insecure-requests") || csp.includes("unsafe-eval")) {
    throw new Error(`Unexpected production CSP: ${csp}`);
  }
  if (!csp.includes("frame-ancestors 'self'")) {
    throw new Error("Production CSP does not constrain frame ancestors");
  }
  if (!home.headers.get("strict-transport-security")) {
    throw new Error("Production HSTS header is missing");
  }
  if (home.headers.get("x-powered-by")) {
    throw new Error("x-powered-by leaked in production");
  }
  if (home.headers.get("x-content-type-options") !== "nosniff") {
    throw new Error("nosniff header is missing in production");
  }

  console.log("Production build and header smoke checks passed.");
} finally {
  server.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
  server.stdout.destroy();
  server.stderr.destroy();
}
