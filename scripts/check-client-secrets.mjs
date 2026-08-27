import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const staticDir = path.join(root, ".next", "static");

try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {
  // Hosted CI may inject secrets directly instead of creating an env file.
}

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesUnder(target)));
    else files.push(target);
  }
  return files;
}

const forbiddenValues = [
  process.env.SUPABASE_SECRET_KEY,
  process.env.DEMO_AUTHOR_PASSWORD,
  process.env.DEMO_VISITOR_PASSWORD,
].filter((value) => typeof value === "string" && value.length >= 8);
const forbiddenPatterns = [/sb_secret_[A-Za-z0-9_-]{16,}/u];
const files = await filesUnder(staticDir);
const findings = [];

for (const file of files) {
  if (!/\.(?:js|css|json|map)$/u.test(file)) continue;
  const content = await readFile(file, "utf8");
  for (const value of forbiddenValues) {
    if (content.includes(value)) {
      findings.push(`${path.relative(root, file)} contains a server secret value`);
    }
  }
  for (const pattern of forbiddenPatterns) {
    if (pattern.test(content)) {
      findings.push(
        `${path.relative(root, file)} contains a secret-key-shaped value`,
      );
    }
  }
}

if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log(`Client secret scan passed across ${files.length} static build files.`);
