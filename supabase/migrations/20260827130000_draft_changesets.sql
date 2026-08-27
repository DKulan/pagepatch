create type public.changeset_status as enum (
  'draft',
  'ready',
  'published',
  'rejected'
);

create table public.changesets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  summary text not null default '' check (char_length(summary) <= 500),
  status public.changeset_status not null default 'draft',
  validation_result jsonb check (
    validation_result is null or jsonb_typeof(validation_result) = 'object'
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  validated_at timestamptz,
  published_at timestamptz,
  rejected_at timestamptz
);

create table public.changeset_items (
  id uuid primary key default gen_random_uuid(),
  changeset_id uuid not null references public.changesets(id) on delete cascade,
  region_id uuid not null references public.content_regions(id) on delete restrict,
  base_revision_id uuid not null,
  proposed_data jsonb not null check (jsonb_typeof(proposed_data) = 'object'),
  item_version integer not null default 1 check (item_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (changeset_id, region_id),
  foreign key (base_revision_id, region_id)
    references public.content_revisions(id, region_id)
    on delete restrict
);

create index changesets_owner_updated_idx
  on public.changesets(owner_id, updated_at desc);

create index changeset_items_changeset_idx
  on public.changeset_items(changeset_id, updated_at desc);

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger touch_changesets_updated_at
  before update on public.changesets
  for each row
  execute function public.touch_updated_at();

create trigger touch_changeset_items_updated_at
  before update on public.changeset_items
  for each row
  execute function public.touch_updated_at();

revoke execute on function public.touch_updated_at()
  from public, anon, authenticated;

alter table public.changesets enable row level security;
alter table public.changesets force row level security;
alter table public.changeset_items enable row level security;
alter table public.changeset_items force row level security;

create policy author_reads_own_changesets
  on public.changesets
  for select
  to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1
      from public.profiles profile
      where profile.user_id = auth.uid()
        and profile.role = 'author'
    )
  );

create policy author_reads_own_changeset_items
  on public.changeset_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.changesets changeset
      where changeset.id = changeset_items.changeset_id
        and changeset.owner_id = auth.uid()
    )
  );

grant select on public.changesets, public.changeset_items to authenticated;

comment on table public.changesets is
  'Author-owned draft boundary. Publication is unavailable to WebMCP tools.';
comment on table public.changeset_items is
  'Validated structured region proposals pinned to an immutable base revision.';
