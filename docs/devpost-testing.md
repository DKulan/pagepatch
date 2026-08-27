# Private Devpost testing instructions

> This checked-in file is a credential-free template. Paste the generated judge email and password directly into Devpost's private testing-instructions field. Never commit them to this repository or show the password in the demo video.

## Hosted application

- URL: https://pagepatch.vercel.app
- Browser: latest ChatGPT desktop built-in browser
- Account role: dedicated non-production `author`
- Email: `[paste DEMO_AUTHOR_EMAIL from .env.hosted.local]`
- Password: `[paste DEMO_AUTHOR_PASSWORD from .env.hosted.local or macOS Keychain]`

The locally generated password is also available to the project owner with:

```bash
security find-generic-password -s pagepatch-demo-author -a DKulan -w
```

## Prerequisites

WebMCP site-tool availability depends on the ChatGPT desktop version, account/workspace rollout, and selected model. Use a model with site tools enabled. If PagePatch is not selected automatically, mention it through `@Browser`, open the site in the built-in browser, and inspect **Site tools → Available site tools**.

## Expected access boundary

1. Before login, PagePatch registers no author tools.
2. Log in at `/login` using the supplied author account.
3. `/author` shows **12 author tools active**.
4. Available tools cover session checks, region/constraint reads, draft creation/editing, image handoff/analysis/decision, status, validation, and preview.
5. There is intentionally no publish, approve, reject, or restore tool. Those commitments remain visible website controls.

## Recommended text-flow test

Send:

> @Browser On PagePatch, change the free trial from 14 days to 7 days for new monthly customers only. Preserve the annual 30-day rollout and every existing-customer term. Stage all required homepage, monthly pricing, and FAQ copy, validate it, and open the exact preview. Do not publish.

Expected results:

- The agent reads live registered regions and immutable revision IDs.
- A persistent draft appears in `/author`; the live public pages remain at 14 days.
- Annual rollout and existing-customer regions are reported as protected.
- Cross-page claim/copy validation must pass before the draft becomes `ready`.
- `create_preview` returns a private `/preview/<id>` URL.
- Desktop/mobile frames render the draft through the production page components.
- Only the author can click **Approve & publish** or **Reject draft**.
- Approval changes all affected public pages atomically and creates a receipt.
- **Prepare restore draft** creates new reviewable history; it never rewrites the prior receipt.

## Recommended image-flow test

1. Ask the agent to inspect `home.hero.image`.
2. Ask it to prepare an upload with meaningful alt text.
3. Open the returned same-site handoff URL and choose/drop a JPEG, PNG, or WebP.
4. Ask the agent to analyze the resulting proposal ID.
5. Confirm that it reports current/candidate dimensions, 16:9 crop impact, source/output format, bytes, rendition details, and warnings.
6. Explicitly answer `proceed` or `cancel`; no image is staged before that answer.
7. If proceeding, validate and inspect the private exact preview. Publication still requires the website button.

Accepted inputs are non-animated JPEG/PNG/WebP up to 8 MiB and 20 megapixels. SVG, animation, spoofed formats, and pixel-bomb dimensions fail closed.

## Important limitations

- ChatGPT currently exposes no site-readable URL, path, ID, or attachment reference for an image pasted into chat. PagePatch therefore uses an authenticated same-site direct-to-private-Storage handoff; it does not serialize binary/base64 through tool JSON.
- This is a dedicated non-production judging environment with one shared author account. Concurrent judges editing the same region can correctly receive revision/state conflicts.
- PagePatch accepts only predefined structured fields and raster image slots. It cannot edit arbitrary HTML, CSS, JavaScript, SVG, or application source.
- WebMCP is experimental and browser support is currently the main external availability risk.

## Owner reset after judging

To return the hosted application to the deterministic baseline, empty the private bucket, run `supabase/seed.sql` against the linked hosted database, and truncate `public.changesets cascade`. Do not recreate the judge users; they are independent Supabase Auth records with application profiles.
