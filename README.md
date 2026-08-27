# PagePatch

PagePatch is a WebMCP proof of concept where an authenticated author can let an AI agent stage structured website edits, inspect the exact site-rendered preview, and retain the final publish decision.

It is intentionally **not** a hosted CMS or arbitrary page builder. The application owns authentication, schemas, content revisions, image policy, drafts, rendering, approval, and audit history.

## Current status

The repository contains the Step 1 feasibility baseline:

- Next.js 16.3.3, React 19.2.8, TypeScript, and Tailwind CSS
- Official `@supabase/ssr` browser/server/proxy patterns
- Local Supabase project managed by the Supabase CLI
- Vitest and Playwright baselines
- A feature-detected WebMCP probe with registration cleanup via `AbortSignal`
- A temporary `probe_image_handoff` tool for testing whether ChatGPT can supply a site-readable reference for an image pasted into chat

The probe tools are read-only. Production content-mutation tools will only be registered after the server confirms an authenticated `author` role.

## Local setup

Prerequisites: Node 20+, pnpm 10+, Docker, and Supabase CLI 2+.

```bash
pnpm install
supabase start
cp .env.example .env.local
supabase status -o env
```

Populate `.env.local` from the local status output:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
SUPABASE_SECRET_KEY=<SECRET_KEY>
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

Never commit `.env.local` or a hosted Supabase secret key.

Start the app:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

Playwright injects a standards-shaped `document.modelContext` test double. This verifies the registration, execution, and abort lifecycle but does not replace the required manual ChatGPT built-in-browser check.

## WebMCP feasibility check

Use the latest ChatGPT desktop app, a supported personal workspace, and a model with site tools enabled (current OpenAI guidance names GPT-5.6 Sol or Terra):

1. Start PagePatch locally and open `http://localhost:3000` in ChatGPT's built-in browser.
2. Open **Site tools → Available site tools** in the address bar.
3. Confirm `get_pagepatch_probe` and `probe_image_handoff` appear.
4. Ask ChatGPT to invoke `get_pagepatch_probe`; expect structured JSON with `ok: true` and `transport: structured-json`.
5. Paste an image into chat and ask ChatGPT to call `probe_image_handoff` with any URL or attachment reference it can expose for that image.
6. Record the returned `referenceKind` and whether ChatGPT could call the tool at all. The probe never fetches, echoes, or stores the reference.

### Feasibility record

| Check | Result |
|---|---|
| Registration/execution through automated browser harness | Passed |
| Registration in ChatGPT built-in browser | Pending manual check |
| Pasted-chat image produces a site-readable HTTPS reference | Pending manual check |

WebMCP's documented inputs are JSON Schema values; it does not currently define a binary `File`, `Blob`, or ChatGPT-attachment argument. Unless the manual check proves a safe HTTPS handoff, PagePatch will use the agreed deterministic fallback: the agent creates a short-lived upload intent, the author pastes/drops the image on an authenticated PagePatch route, and the browser uploads directly to private Supabase Storage. Image bytes will never be serialized through tool JSON.

## GitHub ownership

The intended public repository owner is the personal GitHub account [`DKulan`](https://github.com/DKulan). Repository-local commits use Daniel Knight's personal Git identity.

## License

MIT
