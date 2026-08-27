# PagePatch demo script

**Target runtime:** 2:45–2:55

**Recording surface:** ChatGPT desktop built-in browser, with PagePatch open at `https://pagepatch.vercel.app`

## Before recording

1. Reset hosted content to the deterministic 14-day baseline and clear old demo changesets.
2. Sign out of PagePatch, close unrelated tabs, and set browser zoom to 100%.
3. Put the dedicated author credentials in a local password manager; never show the password on screen.
4. Confirm **Site tools → Available site tools** shows the twelve PagePatch author tools after login.
5. Keep one suitable JPEG/PNG/WebP image ready for the optional image beat.
6. Use a supported ChatGPT model and mention PagePatch through `@Browser` if site tools are not selected automatically.

## 0:00–0:18 — Product and problem

**Show:** the live homepage, pricing page, and FAQ.

**Voiceover:**

> This is PagePatch: an existing website that becomes its own agent-native CMS. The site—not the agent—owns authentication, schemas, policy, rendering, and publication. No Contentful, Sanity, or second CMS subscription is involved.

## 0:18–0:35 — Role-aware tools

**Show:** log in with the dedicated author account, then briefly open the site-tools list.

**Voiceover:**

> Signed-out visitors receive no content tools. This authenticated author receives twelve draft and preview tools. Notice what is deliberately absent: there is no publish, approve, reject, or restore tool.

## 0:35–1:18 — Stage a cross-page policy change

Send this prompt:

> @Browser On PagePatch, change the free trial from 14 days to 7 days for new monthly customers only. Preserve the annual 30-day rollout and every existing-customer term. Stage the homepage, monthly pricing, and required FAQ copy, validate the draft, and open the exact preview. Do not publish.

**Show while the agent works:** PagePatch's visible tool-activity status and the draft appearing in author history.

**Voiceover:**

> The agent carries intent, but every call is reauthorized by the live browser session. Edits are structured, revision-pinned draft data—never HTML, CSS, JavaScript, or source code. The public site is still unchanged.

If the first validation intentionally reports a missing or contradictory region, say:

> Correct only the required new-monthly copy, then revalidate. Keep protected audiences unchanged.

## 1:18–1:55 — Exact private preview

**Show:** the private review URL, before/after diffs, desktop/mobile toggle, and homepage/pricing/FAQ tabs.

**Voiceover:**

> PagePatch validates structured claims across all three pages, blocks stale revisions and protected audiences, and creates a deterministic manifest. This is not an approximation: preview and production share the exact same components, content resolver, CSS, and breakpoints. Only this owning author session can open it.

## 1:55–2:15 — Human publication

**Show:** click **Approve & publish** in the website UI, then refresh the public homepage and pricing page.

**Voiceover:**

> The agent cannot make the commitment. I approve in the website. One database transaction locks the draft and affected regions, rechecks the manifest and base revisions, advances all pointers together, and writes an immutable receipt.

## 2:15–2:42 — Image safety beat

Use a prepared image proposal or a tightly edited recording of this flow:

1. Ask the agent to inspect the homepage hero image and prepare a replacement.
2. Open the same-site handoff and drop the image.
3. Return to ChatGPT and ask it to analyze the proposal.
4. Show dimensions, crop fraction, format conversion, byte impact, and the explicit proceed/cancel requirement.

**Voiceover:**

> ChatGPT does not expose a safe site-readable reference for pasted image bytes, so PagePatch refuses to invent one. The fallback uploads directly to private Storage. The server decodes, limits, strips metadata, crops, and re-encodes deterministic WebP renditions. The agent must surface the implications and receive an explicit proceed or cancel before the image can enter the draft.

## 2:42–2:55 — Close

**Show:** published receipt and **Prepare restore draft** in author history.

**Voiceover:**

> Publication is atomic, audited, and reversible only through new reviewed history. PagePatch gives agents real leverage while keeping authority, rendering, and irreversible decisions inside the application.

## Recording fallback

If agent latency threatens the limit, cut only waiting time. Keep tool invocations, the exact preview, the website approval click, and the final public result visible. Do not imply that ChatGPT transferred pasted image bytes directly or that the agent published content.
