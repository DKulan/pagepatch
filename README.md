# PagePatch

PagePatch is a WebMCP proof of concept where an authenticated author can let an AI agent stage structured website edits, inspect the exact site-rendered preview, and retain the final publish decision.

It is intentionally **not** a hosted CMS or arbitrary page builder. The application owns authentication, schemas, content revisions, image policy, drafts, rendering, approval, and audit history.

## Live proof of concept

- Production: [pagepatch.vercel.app](https://pagepatch.vercel.app)
- Source: [github.com/DKulan/pagepatch](https://github.com/DKulan/pagepatch)
- Dedicated judge credentials are supplied only in the private Devpost testing instructions.

The deployed proof of concept includes:

- Next.js 16.3.3, React 19.2.8, TypeScript, Tailwind CSS, Supabase, Vitest, and Playwright
- A polished database-backed homepage, pricing page, and FAQ rendered through shared typed regions
- Immutable content revisions, current-revision pointers, deterministic seed data, RLS, and a security-invoker published-content view
- Separate new-monthly, annual, and existing-customer policy claims for the trial-change demo
- A checked-in 1600×900/800×450 WebP hero asset and application-owned image-slot constraints
- Supabase email/password sessions with application-owned `visitor` and `author` profiles
- Private Storage with path-scoped signed upload intents and no generic browser write privilege
- Same-origin/content-type guards and server reauthorization for WebMCP endpoints
- A server-gated author tool bridge whose retained calls fail after logout
- A feature-detected development-only WebMCP probe with registration cleanup via `AbortSignal`
- Visible website-only approve/reject controls with atomic publication and immutable receipts
- Immutable author audit history and restore-as-a-new-validated-changeset
- A recorded ChatGPT attachment result and the selected same-site upload fallback

The feasibility probe is confined to `/dev/webmcp` in development. Signed-out and `visitor` sessions register no author tools. A verified author receives twelve operational site tools:

- `get_author_session`
- `list_editable_regions`
- `get_content_constraints`
- `create_changeset`
- `edit_content`
- `inspect_image_slot`
- `prepare_image_upload`
- `analyze_image_candidate`
- `resolve_image_proposal`
- `get_changeset_status`
- `validate_changeset`
- `create_preview`

The mutation tools are draft/state-transition only. There is intentionally no publish tool. `get_changeset_status` lets an agent resume safely with current changeset/item versions, validation issues or manifest, and the private review URL.

## Local setup

Prerequisites: Node 20+, pnpm 10+, Docker, and Supabase CLI 2.115+.

```bash
pnpm install
supabase start
cp .env.example .env.local
supabase status -o env
```

Populate `.env.local`, including dedicated local author/visitor credentials, then run:

```bash
pnpm supabase:reset
```

Populate `.env.local` from the local status output:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
SUPABASE_SECRET_KEY=<SECRET_KEY>
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

Never commit `.env.local`, demo passwords, or a hosted Supabase secret key. `pnpm supabase:reset` applies migrations, regenerates database types, and idempotently creates the two non-production test users.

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

`pnpm verify` runs lint, generated-route type checking, unit/integration tests, serial shared-database Playwright flows, a production build, and a client-bundle secret scan. `pnpm assets:seed` reproducibly regenerates the checked-in WebP fixture.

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

The implemented pipeline accepts JPEG/PNG/WebP up to 8 MiB and 20 megapixels, verifies decodability and actual format, rejects animation/SVG, auto-orients, center-crops to the registered slot, strips metadata, and emits 800×450 and 1600×900 WebP renditions. The analysis tool reports current/candidate metadata, crop fraction, low-resolution/byte/format warnings, and always requires an explicit `proceed` or `cancel`. Proceed stages the private asset; cancel and rejection orphan it. Publication marks the asset published in the same transaction as the content revision, and the authenticated media route becomes publicly cacheable only then. Intent and token states serialize authorization/completion, expired raw uploads are repeatedly removed, and orphaned normalized rendition objects receive deterministic cleanup.

## Authentication and authorization

Supabase proves identity; `public.profiles.role` is the authoritative application role. Users may read only their own profile and cannot promote themselves. Every protected endpoint calls `requireAuthor()` again before doing work; dynamic tool registration is never treated as the security boundary.

- Anonymous: public published content only; no author tool registration
- `visitor`: authenticated but still no author tools or private draft access
- `author`: receives the author bridge and access to author-owned private Storage paths

Every `/api/webmcp/*` operation requires a valid author session, same origin, JSON content type, a bounded body, and schema-valid input. Preview and draft-asset responses remain private; published normalized assets are served with immutable public caching.

Browser clients receive read-only RLS access to owned drafts but no direct insert/update/delete privilege. Draft mutation goes through the same-origin server layer, which validates region schemas, editable fields, field budgets, protected audiences, ownership, state, and the expected immutable revision before using its server-only database client.

The client bridge combines each invocation signal with its registration lifecycle signal, shows running/completed/failed tool activity, refreshes author UI after state changes, and immediately aborts/unregisters the entire catalog on logout or Supabase `SIGNED_OUT`. A server check still gates every retained call. Status and validation responses enforce a 1,400-byte serialized ceiling with explicit counts and a compact fallback rather than silently overflowing the WebMCP result budget.

## Draft editing seam

`create_changeset` persists an author-owned `draft`. `edit_content` shallow-merges validated top-level fields into a full structured proposal pinned to `base_revision_id`; nested objects must be supplied whole. Repeated edits build on the existing proposal, survive reloads, and appear in `/author`. Each item carries a monotonic `item_version`; a row-locking database function mutates the item and changeset version in one transaction, turning simultaneous writes into one success plus one explicit conflict rather than silent data loss. The published pointer never moves, so `/`, `/pricing`, and `/faq` remain unchanged until the later website approval flow.

Protected annual/existing-customer regions reject editing, stale revision IDs return `REVISION_CONFLICT`, image fields are accepted only through their warning/decision workflow, and malformed/arbitrary fields return stable errors.

## Validation and exact preview

`validate_changeset` overlays the complete draft across all published pages and checks:

- Base revisions still match live pointers
- Protected audiences remain untouched
- Required structured claims exist
- Bound copy fields reflect their structured claim value
- The same claim/audience agrees across homepage, pricing, and FAQ

Invalid drafts remain editable and return compact actionable issues. Valid drafts transition to `ready`, lock further edits, and receive a deterministic SHA-256 manifest. Row-locking edit/validation transactions prevent a ready manifest from racing an in-flight edit. If live content changes afterward, validation atomically demotes the stale draft and reports the item version; an explicit three-way rebase preserves non-conflicting live and draft fields and requires the agent to resolve same-field conflicts.

`create_preview` returns an authenticated `/preview/<changeset-id>` URL only for an owned `ready` changeset. The review workspace provides page and desktop/mobile controls, structured before/after diffs, and iframes that render the draft overlay through the exact same `HomePageView`, `PricingPageView`, `FaqPageView`, `ContentRegion`, header, footer, CSS, and responsive breakpoints as the live site. Every preview and iframe request rechecks session, ownership, state, and current base revisions.

## Human publication, audit, and restore

Approve and Reject are visible website controls, never WebMCP tools. The publication transaction locks the changeset and every affected region, rechecks role, ownership, state, draft version, validation manifest, and base pointers, inserts immutable revisions, advances every pointer, and writes the audit receipt together. Any conflict rolls back the entire operation. Rejection advances no content pointer and leaves a read-only receipt.

Published and rejected preview URLs become decision receipts with their structured before/after diff. Audit events reject update/delete attempts. A published changeset offers **Prepare restore draft**: this creates a new changeset from the source publication's prior immutable revisions, validates it, and requires another exact preview and human approval. Restore therefore adds history instead of rewriting it.

## Published content seam

Public pages use a cookie-free Supabase client and fresh server rendering. `src/lib/content/repository.ts` reads the RLS-protected `published_content` view; `src/lib/content/map-published-content.ts` rejects malformed JSON; `src/lib/content/resolve-content.ts` selects published or authenticated changeset-overlay sources. Rendering never accepts HTML.

The anonymous role may select published pages, regions, assets, and only each region's current revision. It receives no insert/update/delete policy. A database trigger rejects updates or deletes to revision history even for the administrative integration-test client.

## Hardening and verification

Every route receives a CSP plus referrer, permissions, framing, and MIME-sniffing protections; HTTPS deployments also receive HSTS and insecure-request upgrades. The CSP allows only the application origin plus the configured Supabase origin for connections, while preserving same-origin exact-preview iframes.

Automated coverage includes authorization/RLS, forged and retained calls, revisions and transaction races, validation and claim-copy contradictions, private previews, publication/rejection/restore, signed image upload races and cleanup, MIME/pixel/metadata safety, responsive overflow across public/login/author/upload/preview/receipt states, production headers, and serious/critical WCAG A/AA checks. The complete agent workflow runs in Chromium (matching the target built-in browser), while the public responsive site also runs in Firefox. Production dependencies currently report no known audit vulnerabilities. The build fails if an actual Supabase secret or demo password appears in `.next/static`.

Additional material:

- [`docs/security-model.md`](docs/security-model.md) — trust boundaries and deliberate POC limitations
- [`docs/demo-script.md`](docs/demo-script.md) — rehearsed under-three-minute recording
- [`docs/devpost-submission.md`](docs/devpost-submission.md) — paste-ready submission narrative
- [`docs/devpost-testing.md`](docs/devpost-testing.md) — credential-free private testing template

## Repository ownership

The public repository belongs to the personal GitHub account [`DKulan`](https://github.com/DKulan). Repository-local commits use Daniel Knight's personal Git identity.

## License

MIT
