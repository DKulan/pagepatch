import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [react()],
    resolve: {
      tsconfigPaths: true,
    },
    test: {
      environment: "jsdom",
      env: {
        NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
          env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY,
      },
      include: ["tests/{unit,integration}/**/*.test.{ts,tsx}"],
      setupFiles: ["./tests/setup.ts"],
    },
  };
});
