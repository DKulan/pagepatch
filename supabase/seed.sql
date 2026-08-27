begin;
set constraints all deferred;

truncate table public.changesets, public.content_revisions, public.content_regions, public.assets, public.pages cascade;

insert into public.pages (id, slug, title, nav_label, sort_order)
values
  ('11111111-1111-4111-8111-111111111111', 'home', 'PagePatch', 'Home', 10),
  ('22222222-2222-4222-8222-222222222222', 'pricing', 'Pricing', 'Pricing', 20),
  ('33333333-3333-4333-8333-333333333333', 'faq', 'Frequently asked questions', 'FAQ', 30);

insert into public.assets (
  id, storage_path, delivery_path, mime, width, height, bytes, sha256,
  renditions, lifecycle
)
values (
  'aa000000-0000-4000-8000-000000000001',
  'seed/hero-workspace-1600.webp',
  '/images/hero-workspace-1600.webp',
  'image/webp',
  1600,
  900,
  15796,
  '5658cc0aad5a4f73dffce769b851d08977708ad858415659befd9459b37bfccf',
  $$[{"src":"/images/hero-workspace-800.webp","width":800,"height":450,"bytes":7178,"sha256":"76dde827750bbb771f6557def4961b18ae8b92f098a032bcf7e0879a94e9f908"},{"src":"/images/hero-workspace-1600.webp","width":1600,"height":900,"bytes":15796,"sha256":"5658cc0aad5a4f73dffce769b851d08977708ad858415659befd9459b37bfccf"}]$$::jsonb,
  'published'
);

insert into public.content_regions (
  id, page_id, region_key, label, kind, constraints, audience_tags,
  sort_order, current_revision_id
)
values
  (
    '11000000-0000-4000-8000-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'home.hero.copy',
    'Homepage hero copy',
    'hero',
    $${"editableFields":["eyebrow","heading","body","trialLine","primaryCta.label","primaryCta.href","secondaryCta.label","secondaryCta.href","claims"],"maxLengths":{"eyebrow":56,"heading":76,"body":220,"trialLine":120,"primaryCta.label":32},"requiredClaims":["trial_days:new_monthly"],"claimTextBindings":[{"claim":"trial_days:new_monthly","fields":["trialLine"]}]}$$::jsonb,
    array['new_monthly'],
    10,
    '11900000-0000-4000-8000-000000000001'
  ),
  (
    '11000000-0000-4000-8000-000000000002',
    '11111111-1111-4111-8111-111111111111',
    'home.hero.image',
    'Homepage hero image',
    'image',
    $${"editableFields":["asset","alt"],"slot":{"aspectRatio":"16:9","renditions":[{"width":1600,"height":900},{"width":800,"height":450}],"preferredMime":"image/webp","maxBytes":350000,"quality":82}}$$::jsonb,
    array[]::text[],
    20,
    '11900000-0000-4000-8000-000000000002'
  ),
  (
    '11000000-0000-4000-8000-000000000003',
    '11111111-1111-4111-8111-111111111111',
    'home.metrics',
    'Homepage proof metrics',
    'metrics',
    $${"editableFields":["items"],"maxItems":3,"maxLengths":{"label":44}}$$::jsonb,
    array[]::text[],
    30,
    '11900000-0000-4000-8000-000000000003'
  ),
  (
    '11000000-0000-4000-8000-000000000004',
    '11111111-1111-4111-8111-111111111111',
    'home.features',
    'Homepage feature grid',
    'feature_grid',
    $${"editableFields":["eyebrow","heading","body","items"],"minItems":3,"maxItems":3,"maxLengths":{"heading":72,"item.title":48,"item.body":150}}$$::jsonb,
    array[]::text[],
    40,
    '11900000-0000-4000-8000-000000000004'
  ),
  (
    '11000000-0000-4000-8000-000000000005',
    '11111111-1111-4111-8111-111111111111',
    'home.closing',
    'Homepage closing call to action',
    'cta',
    $${"editableFields":["eyebrow","heading","body","cta.label","cta.href"],"maxLengths":{"heading":72,"body":180,"cta.label":32}}$$::jsonb,
    array[]::text[],
    50,
    '11900000-0000-4000-8000-000000000005'
  ),
  (
    '22000000-0000-4000-8000-000000000001',
    '22222222-2222-4222-8222-222222222222',
    'pricing.intro',
    'Pricing page introduction',
    'section_intro',
    $${"editableFields":["eyebrow","heading","body"],"maxLengths":{"heading":76,"body":190}}$$::jsonb,
    array[]::text[],
    10,
    '22900000-0000-4000-8000-000000000001'
  ),
  (
    '22000000-0000-4000-8000-000000000002',
    '22222222-2222-4222-8222-222222222222',
    'pricing.monthly',
    'Monthly plan card',
    'pricing_plan',
    $${"editableFields":["name","price","cadence","description","trialLine","features","cta.label","cta.href","claims"],"maxLengths":{"description":140,"trialLine":110,"cta.label":32},"requiredClaims":["trial_days:new_monthly"],"claimTextBindings":[{"claim":"trial_days:new_monthly","fields":["trialLine","cta.label"]}]}$$::jsonb,
    array['new_monthly'],
    20,
    '22900000-0000-4000-8000-000000000002'
  ),
  (
    '22000000-0000-4000-8000-000000000003',
    '22222222-2222-4222-8222-222222222222',
    'pricing.annual',
    'Annual plan card',
    'pricing_plan',
    $${"editableFields":["name","price","cadence","description","trialLine","features","cta.label","cta.href","claims"],"protectedAudience":true,"requiredClaims":["onboarding_days:annual"]}$$::jsonb,
    array['annual','protected'],
    30,
    '22900000-0000-4000-8000-000000000003'
  ),
  (
    '22000000-0000-4000-8000-000000000004',
    '22222222-2222-4222-8222-222222222222',
    'pricing.existing-customers',
    'Existing customer policy note',
    'policy_note',
    $${"editableFields":["label","heading","body","claims"],"protectedAudience":true}$$::jsonb,
    array['existing_customer','protected'],
    40,
    '22900000-0000-4000-8000-000000000004'
  ),
  (
    '33000000-0000-4000-8000-000000000001',
    '33333333-3333-4333-8333-333333333333',
    'faq.intro',
    'FAQ page introduction',
    'section_intro',
    $${"editableFields":["eyebrow","heading","body"],"maxLengths":{"heading":76,"body":190}}$$::jsonb,
    array[]::text[],
    10,
    '33900000-0000-4000-8000-000000000001'
  ),
  (
    '33000000-0000-4000-8000-000000000002',
    '33333333-3333-4333-8333-333333333333',
    'faq.monthly-billing',
    'FAQ monthly billing answer',
    'faq_item',
    $${"editableFields":["question","answer","claims"],"maxLengths":{"question":100,"answer":420},"requiredClaims":["trial_days:new_monthly"],"claimTextBindings":[{"claim":"trial_days:new_monthly","fields":["answer"]}]}$$::jsonb,
    array['new_monthly'],
    20,
    '33900000-0000-4000-8000-000000000002'
  ),
  (
    '33000000-0000-4000-8000-000000000003',
    '33333333-3333-4333-8333-333333333333',
    'faq.annual-rollout',
    'FAQ annual rollout answer',
    'faq_item',
    $${"editableFields":["question","answer","claims"],"protectedAudience":true,"requiredClaims":["onboarding_days:annual"]}$$::jsonb,
    array['annual','protected'],
    30,
    '33900000-0000-4000-8000-000000000003'
  ),
  (
    '33000000-0000-4000-8000-000000000004',
    '33333333-3333-4333-8333-333333333333',
    'faq.existing-customers',
    'FAQ existing customer answer',
    'faq_item',
    $${"editableFields":["question","answer","claims"],"protectedAudience":true}$$::jsonb,
    array['existing_customer','protected'],
    40,
    '33900000-0000-4000-8000-000000000004'
  ),
  (
    '33000000-0000-4000-8000-000000000005',
    '33333333-3333-4333-8333-333333333333',
    'faq.cancel',
    'FAQ cancellation answer',
    'faq_item',
    $${"editableFields":["question","answer"],"maxLengths":{"question":100,"answer":420}}$$::jsonb,
    array[]::text[],
    50,
    '33900000-0000-4000-8000-000000000005'
  );

insert into public.content_revisions (id, region_id, revision_number, data, change_note)
values
  (
    '11800000-0000-4000-8000-000000000001',
    '11000000-0000-4000-8000-000000000001',
    1,
    $${"eyebrow":"A home for product context","heading":"Make product work make sense.","body":"An earlier immutable homepage revision retained for RLS and history verification.","trialLine":"Try the complete workspace before choosing a plan.","primaryCta":{"label":"Explore PagePatch","href":"/pricing"},"secondaryCta":{"label":"Read the FAQ","href":"/faq"},"claims":[{"key":"trial_days","audience":"new_monthly","value":14}]}$$::jsonb,
    'Superseded homepage hero revision'
  ),
  (
    '11900000-0000-4000-8000-000000000001',
    '11000000-0000-4000-8000-000000000001',
    2,
    $${"eyebrow":"Product operations, finally in flow","heading":"Turn scattered feedback into shipped momentum.","body":"PagePatch brings customer signals, decisions, and launch work into one calm workspace—so teams move from evidence to action without losing the thread.","trialLine":"New monthly workspaces explore everything free for two full weeks.","primaryCta":{"label":"Start building free","href":"/pricing"},"secondaryCta":{"label":"See how it works","href":"#workflow"},"claims":[{"key":"trial_days","audience":"new_monthly","value":14}]}$$::jsonb,
    'Initial homepage hero'
  ),
  (
    '11900000-0000-4000-8000-000000000002',
    '11000000-0000-4000-8000-000000000002',
    1,
    $${"assetId":"aa000000-0000-4000-8000-000000000001","alt":"A calm PagePatch workspace organizing research signals into a launch plan"}$$::jsonb,
    'Initial hero artwork'
  ),
  (
    '11900000-0000-4000-8000-000000000003',
    '11000000-0000-4000-8000-000000000003',
    1,
    $${"items":[{"value":"38%","label":"less time lost to status hunting"},{"value":"2.4×","label":"faster evidence-to-decision cycles"},{"value":"1","label":"shared source of launch truth"}]}$$::jsonb,
    'Initial proof metrics'
  ),
  (
    '11900000-0000-4000-8000-000000000004',
    '11000000-0000-4000-8000-000000000004',
    1,
    $${"eyebrow":"Built for the messy middle","heading":"Every decision keeps its evidence.","body":"Move from raw feedback to a launch-ready plan without rebuilding context in another tool.","items":[{"number":"01","title":"Collect the signal","body":"Bring interviews, support themes, and usage notes into one living evidence stream."},{"number":"02","title":"Resolve the tradeoff","body":"Connect a decision to the source, owner, audience, and constraint that shaped it."},{"number":"03","title":"Ship with context","body":"Turn approved decisions into launch work while preserving the why behind every change."}]}$$::jsonb,
    'Initial feature story'
  ),
  (
    '11900000-0000-4000-8000-000000000005',
    '11000000-0000-4000-8000-000000000005',
    1,
    $${"eyebrow":"Make the next launch feel lighter","heading":"A calmer operating rhythm starts here.","body":"Give every product decision a clear source, owner, and path to shipped work.","cta":{"label":"Explore pricing","href":"/pricing"}}$$::jsonb,
    'Initial closing CTA'
  ),
  (
    '22900000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001',
    1,
    $${"eyebrow":"Simple by design","heading":"One workspace. Two ways to start.","body":"Choose a flexible monthly plan or commit annually for hands-on rollout support and a lower effective rate."}$$::jsonb,
    'Initial pricing intro'
  ),
  (
    '22900000-0000-4000-8000-000000000002',
    '22000000-0000-4000-8000-000000000002',
    1,
    $${"name":"Monthly","badge":"Start flexible","price":"$24","cadence":"per seat / month","description":"For teams building a reliable product rhythm without an annual commitment.","trialLine":"No charge for 14 days. Billing begins when the trial ends.","features":["Unlimited evidence streams","Decision and launch workspaces","Slack and Linear sync","Weekly signal digest"],"cta":{"label":"Start 14-day trial","href":"/login"},"claims":[{"key":"trial_days","audience":"new_monthly","value":14}]}$$::jsonb,
    'Initial monthly pricing'
  ),
  (
    '22900000-0000-4000-8000-000000000003',
    '22000000-0000-4000-8000-000000000003',
    1,
    $${"name":"Annual","badge":"Best for scale","price":"$19","cadence":"per seat / month, billed annually","description":"For established teams standardizing how product evidence becomes shipped work.","trialLine":"Includes a guided 30-day rollout with workspace design and team onboarding.","features":["Everything in Monthly","Two months free","Dedicated rollout partner","Quarterly workflow review"],"cta":{"label":"Plan an annual rollout","href":"/login"},"claims":[{"key":"onboarding_days","audience":"annual","value":30}]}$$::jsonb,
    'Initial annual pricing'
  ),
  (
    '22900000-0000-4000-8000-000000000004',
    '22000000-0000-4000-8000-000000000004',
    1,
    $${"label":"Existing workspaces","heading":"Your current terms stay yours.","body":"Customers who joined before a policy change keep the trial, price, and billing dates confirmed when their workspace was created.","claims":[{"key":"terms_grandfathered","audience":"existing_customer","value":true}]}$$::jsonb,
    'Initial existing-customer policy'
  ),
  (
    '33900000-0000-4000-8000-000000000001',
    '33000000-0000-4000-8000-000000000001',
    1,
    $${"eyebrow":"Clear before you commit","heading":"Questions, answered without the fine-print maze.","body":"Everything you need to know about trials, rollout, billing, and keeping control of your workspace."}$$::jsonb,
    'Initial FAQ intro'
  ),
  (
    '33900000-0000-4000-8000-000000000002',
    '33000000-0000-4000-8000-000000000002',
    1,
    $${"question":"When will a new monthly workspace be charged?","answer":"Add a card when you create the workspace, but nothing is charged during the trial. Billing starts on day 15 unless you cancel before then.","claims":[{"key":"trial_days","audience":"new_monthly","value":14}]}$$::jsonb,
    'Initial monthly billing FAQ'
  ),
  (
    '33900000-0000-4000-8000-000000000003',
    '33000000-0000-4000-8000-000000000003',
    1,
    $${"question":"How does the annual rollout work?","answer":"Annual teams get a separate 30-day guided rollout for workspace design, migration, and team onboarding. That rollout is not the monthly free-trial policy.","claims":[{"key":"onboarding_days","audience":"annual","value":30}]}$$::jsonb,
    'Initial annual rollout FAQ'
  ),
  (
    '33900000-0000-4000-8000-000000000004',
    '33000000-0000-4000-8000-000000000004',
    1,
    $${"question":"Do policy changes alter an existing workspace?","answer":"No. Existing workspaces keep the trial, pricing, and billing terms accepted at creation. New policies apply only to the audiences named in the announcement.","claims":[{"key":"terms_grandfathered","audience":"existing_customer","value":true}]}$$::jsonb,
    'Initial existing-customer FAQ'
  ),
  (
    '33900000-0000-4000-8000-000000000005',
    '33000000-0000-4000-8000-000000000005',
    1,
    $${"question":"Can I cancel or export my work?","answer":"Yes. Cancel before the next billing date from workspace settings. Your workspace remains readable through the paid period, and you can export decisions, evidence, and launch records at any time."}$$::jsonb,
    'Initial cancellation FAQ'
  );

commit;
