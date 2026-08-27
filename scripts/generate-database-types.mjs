import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const status = execFileSync("supabase", ["status", "-o", "env"], {
  cwd: root,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});
const databaseUrl = status.match(/^DB_URL="([^"]+)"$/m)?.[1];
if (!databaseUrl) {
  throw new Error("Local Supabase status did not provide DB_URL");
}

const output = execFileSync(
  "supabase",
  [
    "gen",
    "types",
    "typescript",
    "--db-url",
    databaseUrl,
    "--schema",
    "public",
  ],
  { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

await writeFile(
  path.join(root, "src", "types", "database.ts"),
  `${output.trimEnd()}\n`,
);

console.log("Generated src/types/database.ts");
