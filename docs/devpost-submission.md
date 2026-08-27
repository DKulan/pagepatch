# Devpost submission draft

## Project name

PagePatch

## Tagline

Turn your authenticated website into its own agent-native CMS—without giving the agent a publish button.

## Links

- Live application: https://pagepatch.vercel.app
- Source: https://github.com/DKulan/pagepatch
- Demo video: `[add final video URL]`

## Inspiration

AI agents can draft useful website changes, but the last mile is usually unsafe or fake: the agent edits source, talks to a separate CMS, previews an approximation, or receives credentials powerful enough to publish. Existing sites already know their users, policy, schemas, and production rendering. PagePatch asks a simpler question: what if the real authenticated site exposed exactly the draft capabilities an author needs, while keeping every commitment inside the application?

## What it does

PagePatch is a complete fictional SaaS website whose authenticated author session exposes twelve WebMCP tools. An agent can discover editable regions, read constraints and live revision IDs, create a persistent changeset, stage structured copy, reconcile a policy claim across homepage/pricing/FAQ, validate the result, and open a private exact preview.

The site owns the hard boundaries:

- signed-out and `visitor` sessions receive no author tools;
- every call rechecks the Supabase session, application role, ownership, origin, content type, schema, state, and revision;
- annual and existing-customer policy regions are protected;
- draft and live data remain separate until approval;
- preview renders through the same React components, resolver, CSS, and breakpoints as production;
- publication/rejection are visible website controls, never tools;
- one PostgreSQL transaction publishes every affected region and immutable audit receipt together;
- restore creates a new validated changeset instead of rewriting history.

PagePatch also handles image replacement without pretending ChatGPT can transfer pasted attachment bytes. The agent creates a short-lived handoff. The author uploads directly to private Supabase Storage, where PagePatch verifies and decodes the raster image, enforces 8 MiB/20 MP limits, strips metadata, applies the registered crop, and emits deterministic WebP renditions. The agent receives dimensions, crop/format/byte implications and must obtain an explicit proceed/cancel answer before staging.

## How we built it

- Next.js 16 App Router, React 19, TypeScript, and Tailwind CSS
- WebMCP `document.modelContext.registerTool()` integration with session-aware registration and cancellation
- Supabase Auth, PostgreSQL, RLS, immutable revisions, row-locking RPCs, and private Storage
- Sharp for server-side image decode/normalize/rendition generation
- Vercel for the production deployment
- Vitest and Playwright for unit, integration, authorization, transaction-race, accessibility, responsive, and hosted-flow coverage

The public and preview paths share `HomePageView`, `PricingPageView`, `FaqPageView`, `ContentRegion`, the content resolver, styles, and breakpoints. Tool results stay below a 1,400-byte serialized budget. Mutation tools can only create or transition drafts; none can publish.

## Challenges we ran into

The first real ChatGPT invocation supplied `execute(input, {})`, while a stricter draft implementation assumed `options.signal` always existed. PagePatch now accepts all observed execution shapes while retaining lifecycle cancellation.

We also tested pasted-chat image transfer directly. ChatGPT could understand the image but exposed no safe site-readable URL, path, attachment ID, or reference. Instead of inventing one—or pushing binary/base64 through tool JSON—we built the authenticated same-site upload handoff.

Concurrency required database-level answers, not UI optimism. Draft item edits use compare-and-swap versions and row locks. Validation, publication, image decisions, and restore have state-specific transactional checks. An early choice of SQLSTATE `40001` caused PostgREST retries and long timeouts; application conflicts now use explicit `PT409`, `PT412`, and `PT422` errors.

## Accomplishments that we're proud of

- WebMCP is the product mechanism, not a decorative chat layer.
- The agent removes cross-page reconciliation work while the application retains authority.
- The exact preview is genuinely production rendering with a private draft overlay.
- There is no publish tool, even for the author role.
- Text and image changes can publish in one atomic transaction.
- Publication, rejection, and restore leave immutable, readable receipts.
- The hosted flow was exercised end to end, including image processing, publication, anonymous asset delivery, and restore.
- Verification covers 81 unit/integration tests and 33 local Playwright tests, plus production-header and client-secret scans.

## What we learned

Dynamic tool visibility improves agent ergonomics but is never an authorization boundary. The strongest WebMCP applications divide responsibility clearly: the agent interprets intent and coordinates reversible work; the website owns live data, policy, rendering, permissions, and commitments.

We also learned that exact previews are a security and trust feature, not just visual polish. When the author can inspect the real components and breakpoints with structured before/after diffs, approval becomes meaningful.

## What's next

- Multi-author review assignments and organization-scoped roles
- Configurable structured-region registration for additional application surfaces
- Approval policies requiring multiple human reviewers for high-impact regions
- Signed media scanning and configurable crop focal points
- Wider browser support as WebMCP availability expands
- Exportable audit receipts and deployment webhooks after human publication

## Testing and security

Dedicated non-production credentials and exact judge steps belong only in Devpost's private testing-instructions field. The repository intentionally contains no passwords or hosted service secrets. See `docs/devpost-testing.md` for the credential-free template and `README.md` for the complete architecture and limitations.
