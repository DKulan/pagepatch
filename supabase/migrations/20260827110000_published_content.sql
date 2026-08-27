create extension if not exists pgcrypto with schema extensions;

create type public.content_region_kind as enum (
  'hero',
  'image',
  'metrics',
  'feature_grid',
  'section_intro',
  'pricing_plan',
  'policy_note',
  'faq_item',
  'cta'
);

create type public.asset_lifecycle as enum ('draft', 'published', 'orphaned');

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 120),
  nav_label text not null check (char_length(nav_label) between 1 and 40),
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  delivery_path text not null,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  bytes bigint not null check (bytes > 0),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  renditions jsonb not null default '[]'::jsonb check (jsonb_typeof(renditions) = 'array'),
  lifecycle public.asset_lifecycle not null default 'draft',
  created_at timestamptz not null default now()
);

create table public.content_regions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  region_key text not null unique check (region_key ~ '^[a-z0-9]+(?:[._-][a-z0-9]+)*$'),
  label text not null check (char_length(label) between 1 and 120),
  kind public.content_region_kind not null,
  schema_version smallint not null default 1 check (schema_version > 0),
  constraints jsonb not null default '{}'::jsonb check (jsonb_typeof(constraints) = 'object'),
  audience_tags text[] not null default '{}',
  sort_order integer not null default 0,
  is_editable boolean not null default true,
  current_revision_id uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (page_id, sort_order)
);

create table public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.content_regions(id) on delete cascade,
  revision_number integer not null check (revision_number > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  change_note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (region_id, revision_number),
  unique (id, region_id)
);

alter table public.content_regions
  add constraint content_regions_current_revision_fkey
  foreign key (current_revision_id)
  references public.content_revisions(id)
  deferrable initially deferred;

create function public.assert_current_revision_matches_region()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.content_revisions revision
    where revision.id = new.current_revision_id
      and revision.region_id = new.id
  ) then
    raise exception 'current revision % does not belong to region %',
      new.current_revision_id,
      new.id
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create constraint trigger content_regions_current_revision_matches
  after insert or update of current_revision_id on public.content_regions
  deferrable initially deferred
  for each row
  execute function public.assert_current_revision_matches_region();

create function public.reject_content_revision_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'content revisions are immutable; insert a new revision instead'
    using errcode = '55000';
end;
$$;

create trigger content_revisions_are_immutable
  before update or delete on public.content_revisions
  for each row
  execute function public.reject_content_revision_mutation();

create index content_regions_page_sort_idx
  on public.content_regions(page_id, sort_order);

create index content_revisions_region_number_idx
  on public.content_revisions(region_id, revision_number desc);

alter table public.pages enable row level security;
alter table public.pages force row level security;
alter table public.assets enable row level security;
alter table public.assets force row level security;
alter table public.content_regions enable row level security;
alter table public.content_regions force row level security;
alter table public.content_revisions enable row level security;
alter table public.content_revisions force row level security;

create policy pages_public_read
  on public.pages
  for select
  to anon, authenticated
  using (is_published);

create policy published_assets_public_read
  on public.assets
  for select
  to anon, authenticated
  using (lifecycle = 'published');

create policy content_regions_public_read
  on public.content_regions
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.pages page
      where page.id = content_regions.page_id
        and page.is_published
    )
  );

create policy current_content_revisions_public_read
  on public.content_revisions
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.content_regions region
      join public.pages page on page.id = region.page_id
      where region.id = content_revisions.region_id
        and region.current_revision_id = content_revisions.id
        and page.is_published
    )
  );

create view public.published_content
with (security_invoker = true)
as
select
  page.id as page_id,
  page.slug as page_slug,
  page.title as page_title,
  page.nav_label,
  page.sort_order as page_sort_order,
  region.id as region_id,
  region.region_key,
  region.label,
  region.kind,
  region.schema_version,
  region.constraints,
  region.audience_tags,
  region.sort_order as region_sort_order,
  region.is_editable,
  revision.id as revision_id,
  revision.revision_number,
  revision.data,
  revision.change_note,
  revision.created_at as revision_created_at
from public.pages page
join public.content_regions region on region.page_id = page.id
join public.content_revisions revision on revision.id = region.current_revision_id
where page.is_published;

grant usage on schema public to anon, authenticated;
grant select on public.pages, public.assets, public.content_regions, public.content_revisions,
  public.published_content to anon, authenticated;
revoke execute on function public.assert_current_revision_matches_region()
  from public, anon, authenticated;
revoke execute on function public.reject_content_revision_mutation()
  from public, anon, authenticated;

comment on table public.content_revisions is
  'Immutable structured content snapshots. Publishing advances a region pointer.';
comment on column public.content_regions.constraints is
  'Application-owned field, policy, audience, and image-slot constraints exposed to authorized tools.';
