# PagePatch

PagePatch is a WebMCP proof of concept where an authenticated author can let an AI agent stage structured website edits, inspect the exact site-rendered preview, and retain the final publish decision.

It is intentionally **not** a hosted CMS or arbitrary page builder. The application owns authentication, schemas, content revisions, image policy, drafts, rendering, approval, and audit history.

## Current status

The repository contains the completed feasibility and published-content foundations (Steps 1–2):

- Next.js 16.3.3, React 19.2.8, TypeScript, Tailwind CSS, Supabase, Vitest, and Playwright
- A polished database-backed homepage, pricing page, and FAQ rendered through shared typed regions
- Immutable content revisions, current-revision pointers, deterministic seed data, RLS, and a security-invoker published-content view
- Separate new-monthly, annual, and existing-customer policy claims for the trial-change demo
- A checked-in 1600×900/800×450 WebP hero asset and application-owned image-slot constraints
- A feature-detected development-only WebMCP probe with registration cleanup via `AbortSignal`
- A recorded ChatGPT attachment result and the selected same-site upload fallback

The probe tools are read-only and confined to `/dev/webmcp` in development. Production content-mutation tools will only be registered after the server confirms an authenticated `author` role.

## Local setup

Prerequisites: Node 20+, pnpm 10+, Docker, and Supabase CLI 2+.

```bash
pnpm install
supabase start
supabase db reset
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
supabase db reset
pnpm db:types
pnpm verify
```

`pnpm verify` runs lint, generated-route type checking, unit/integration tests, Playwright, and a production build. `pnpm assets:seed` reproducibly regenerates the checked-in WebP fixture.

Playwright injects a standards-shaped `document.modelContext` test double. Tests cover the draft `execute(input, { signal })` shape plus both compatibility shapes observed from ChatGPT: `execute(input)` and `execute(input, {})`. Registration still uses an `AbortSignal` for deterministic cleanup.

## WebMCP feasibility check

Use the latest ChatGPT desktop app, a supported personal workspace, and a model with site tools enabled (current OpenAI guidance names GPT-5.6 Sol or Terra):

1. Start PagePatch locally and open `http://localhost:3000/dev/webmcp` in ChatGPT's built-in browser.
2. Open **Site tools → Available site tools** in the address bar.
3. Confirm `get_pagepatch_probe` and `probe_image_handoff` appear.
4. Ask ChatGPT to invoke `get_pagepatch_probe`; expect structured JSON with `ok: true` and `transport: structured-json`.
5. Paste an image into chat and ask ChatGPT to call `probe_image_handoff` with any URL or attachment reference it can expose for that image.
6. Record the returned `referenceKind` and whether ChatGPT could call the tool at all. The probe never fetches, echoes, or stores the reference.

### Feasibility record

| Check | Result |
|---|---|
| Registration/execution through automated browser harness | Passed |
| Registration in ChatGPT built-in browser | Passed: both probe tools discovered on localhost |
| Probe execution in ChatGPT built-in browser | Passed after accepting `execute(input, {})` without a signal |
| Pasted-chat image produces a site-readable HTTPS reference | Unsupported: ChatGPT exposed no URL, path, ID, or attachment reference |

### Image transport decision

The August 2026 localhost test confirmed that ChatGPT could see an image pasted into its conversation but exposed no URL, path, ID, or attachment reference that could populate the required JSON tool argument. Task/session identifiers were available but were not image references. PagePatch will not invent a reference or serialize binary/base64 through tool JSON.

PagePatch therefore uses the agreed deterministic fallback: the agent creates a short-lived upload intent, the author pastes/drops the same image on an authenticated PagePatch route, and that page uploads directly to private Supabase Storage. Subsequent WebMCP calls use only the resulting proposal ID.

## Published content seam

Public pages use a cookie-free Supabase client and fresh server rendering. `src/lib/content/repository.ts` reads the RLS-protected `published_content` view; `src/lib/content/map-published-content.ts` rejects malformed JSON; `src/lib/content/resolve-content.ts` creates the source seam that authenticated previews will extend later. Rendering never accepts HTML.

The anonymous role may select published pages, regions, assets, and only each region's current revision. It receives no insert/update/delete policy. A database trigger rejects updates or deletes to revision history even for the administrative integration-test client.

## GitHub ownership

The intended public repository owner is the personal GitHub account [`DKulan`](https://github.com/DKulan). Repository-local commits use Daniel Knight's personal Git identity.

## License

MIT
