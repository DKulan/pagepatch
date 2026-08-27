# Security model and POC limitations

## Trust boundary

PagePatch treats WebMCP as an authenticated browser interaction surface, not as authorization. Tool visibility is advisory. Every protected endpoint independently verifies the Supabase session, application-owned `author` role, same origin, JSON content type, bounded/schema-valid input, resource ownership, state, and expected immutable revision or item version.

The application—not the model—owns schemas, authoritative content, validation, private preview rendering, publication, audit history, and asset lifecycle.

## Capabilities

- Anonymous users can read only current published content and published media.
- Authenticated `visitor` users receive no author tools or private draft/media access.
- Authenticated `author` users can read constraints and create/modify their own drafts through server endpoints.
- Browser database clients have no direct draft insert/update/delete privilege.
- No role receives a WebMCP publication, rejection, approval, or restore tool.
- Approve, Reject, and Prepare restore are explicit website controls that reauthorize on the server.

## Content boundary

Only registered structured JSON fields, typed links/claims, and predefined raster image slots are accepted. PagePatch never accepts arbitrary HTML, CSS, JavaScript, SVG, templates, or source edits. Region contracts enforce editable-field allowlists, length/item budgets, protected audiences, and required claims.

## Publication and history

Publication locks the changeset and affected region rows, then verifies ownership, ready state, draft version, validation manifest, and live base pointers. New immutable revisions, current pointers, asset lifecycle, changeset state, and audit receipt commit together or roll back together. Rejection advances no content pointer. Restore creates and validates a new changeset from prior revisions.

## Media boundary

Raw image bytes never pass through WebMCP tool JSON. An author-owned, expiring upload intent authorizes one path-scoped private Storage upload. The completion path checks intent/token state and expiry, downloads the private object server-side, verifies the actual decoded raster format, rejects SVG/animation/spoofing and oversized dimensions, auto-orients, center-crops, strips metadata, and writes deterministic WebP renditions. The raw object is deleted. Candidate renditions stay private until publication.

## Browser hardening

Production responses use CSP, HSTS, frame restrictions, MIME-sniffing protection, a restrictive permissions policy, and a strict referrer policy. Preview iframes are same-origin. Server-only credentials are excluded from browser code and scanned from the production static bundle.

## Deliberate POC limitations

- The hosted judge environment uses one dedicated non-production author account and is not a multi-tenant production service.
- The application implements only `visitor` and `author`; it does not include enterprise organization membership, MFA policy, reviewer assignments, or multi-party approval.
- WebMCP availability depends on experimental ChatGPT desktop/account/model support.
- Pasted-chat images currently have no safe site-readable attachment reference, so image replacement requires the authenticated same-site handoff.
- Upload scanning is decode/re-encode and policy based; there is no external malware-scanning service.
- Cropping is deterministic center crop rather than an author-selected focal point.
- Shared-account concurrent demos can receive intentional revision/state conflicts.
- The fictional SaaS content and policy rules are deterministic demo fixtures, not legal or billing advice.
