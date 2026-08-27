alter table public.assets
  add column owner_id uuid references auth.users(id) on delete restrict,
  add column objects_deleted_at timestamptz;

-- Raw bytes enter only through short-lived signed upload tokens. Browser users
-- receive no general Storage object insert/delete capability.
drop policy if exists author_uploads_own_private_assets on storage.objects;
drop policy if exists author_deletes_own_private_assets on storage.objects;

create type public.upload_intent_status as enum (
  'pending',
  'authorized',
  'processing',
  'processed',
  'failed',
  'expired'
);

create type public.image_proposal_status as enum (
  'pending',
  'accepted',
  'cancelled'
);

create table public.upload_intents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  changeset_id uuid not null references public.changesets(id) on delete cascade,
  region_id uuid not null references public.content_regions(id) on delete restrict,
  declared_filename text check (
    declared_filename is null or char_length(declared_filename) between 1 and 180
  ),
  declared_mime text check (
    declared_mime is null or declared_mime in ('image/jpeg', 'image/png', 'image/webp')
  ),
  declared_bytes bigint check (
    declared_bytes is null or declared_bytes between 1 and 8388608
  ),
  alt_text text not null check (char_length(alt_text) between 1 and 240),
  object_path text not null unique,
  status public.upload_intent_status not null default 'pending',
  error_code text,
  expires_at timestamptz not null,
  upload_token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.image_proposals (
  id uuid primary key default gen_random_uuid(),
  upload_intent_id uuid not null unique references public.upload_intents(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete cascade,
  changeset_id uuid not null references public.changesets(id) on delete cascade,
  region_id uuid not null references public.content_regions(id) on delete restrict,
  base_revision_id uuid not null references public.content_revisions(id) on delete restrict,
  candidate_asset_id uuid not null references public.assets(id) on delete restrict,
  alt_text text not null check (char_length(alt_text) between 1 and 240),
  source_metadata jsonb not null check (jsonb_typeof(source_metadata) = 'object'),
  transform jsonb not null check (jsonb_typeof(transform) = 'object'),
  warnings jsonb not null default '[]'::jsonb check (jsonb_typeof(warnings) = 'array'),
  status public.image_proposal_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create index upload_intents_owner_created_idx
  on public.upload_intents(owner_id, created_at desc);
create index image_proposals_changeset_idx
  on public.image_proposals(changeset_id, created_at desc);

alter table public.upload_intents enable row level security;
alter table public.upload_intents force row level security;
alter table public.image_proposals enable row level security;
alter table public.image_proposals force row level security;

create policy author_reads_own_upload_intents
  on public.upload_intents
  for select
  to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1 from public.profiles profile
      where profile.user_id = auth.uid() and profile.role = 'author'
    )
  );

create policy author_reads_own_image_proposals
  on public.image_proposals
  for select
  to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1 from public.profiles profile
      where profile.user_id = auth.uid() and profile.role = 'author'
    )
  );

grant select on public.upload_intents, public.image_proposals to authenticated;

create function public.accept_image_proposal(
  p_proposal_id uuid,
  p_owner_id uuid,
  p_expected_draft_version integer,
  p_expected_item_version integer
)
returns table (
  proposal_status public.image_proposal_status,
  item_version integer,
  draft_version integer
)
language plpgsql
set search_path = ''
as $$
declare
  v_proposal public.image_proposals%rowtype;
  v_stage record;
begin
  select proposal.*
  into v_proposal
  from public.image_proposals proposal
  where proposal.id = p_proposal_id
    and proposal.owner_id = p_owner_id
  for update;

  if not found then
    raise exception 'image proposal not found' using errcode = 'PT404';
  end if;
  if v_proposal.status <> 'pending' then
    raise exception 'image proposal is already decided' using errcode = 'PT412';
  end if;
  if not exists (
    select 1 from public.assets asset
    where asset.id = v_proposal.candidate_asset_id
      and asset.owner_id = p_owner_id
      and asset.lifecycle = 'draft'
  ) then
    raise exception 'candidate asset is unavailable' using errcode = 'PT409';
  end if;

  select stage.*
  into v_stage
  from public.stage_changeset_item(
    v_proposal.changeset_id,
    p_owner_id,
    p_expected_draft_version,
    v_proposal.region_id,
    v_proposal.base_revision_id,
    p_expected_item_version,
    jsonb_build_object(
      'assetId', v_proposal.candidate_asset_id,
      'alt', v_proposal.alt_text
    )
  ) stage;

  update public.image_proposals proposal
  set status = 'accepted', decided_at = now()
  where proposal.id = p_proposal_id;

  return query
  select
    'accepted'::public.image_proposal_status,
    v_stage.item_version,
    v_stage.draft_version;
end;
$$;

create function public.cancel_image_proposal(
  p_proposal_id uuid,
  p_owner_id uuid
)
returns public.image_proposal_status
language plpgsql
set search_path = ''
as $$
declare
  v_asset_id uuid;
begin
  update public.image_proposals proposal
  set status = 'cancelled', decided_at = now()
  where proposal.id = p_proposal_id
    and proposal.owner_id = p_owner_id
    and proposal.status = 'pending'
  returning candidate_asset_id into v_asset_id;

  if not found then
    raise exception 'pending image proposal not found' using errcode = 'PT404';
  end if;

  update public.assets asset
  set lifecycle = 'orphaned'
  where asset.id = v_asset_id
    and asset.owner_id = p_owner_id
    and asset.lifecycle = 'draft';

  return 'cancelled'::public.image_proposal_status;
end;
$$;

create function public.sync_changeset_asset_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_asset_id uuid;
  v_asset public.assets%rowtype;
begin
  if new.status = 'published' and old.status <> 'published' then
    for v_asset_id in
      select distinct (item.proposed_data ->> 'assetId')::uuid
      from public.changeset_items item
      join public.content_regions region on region.id = item.region_id
      where item.changeset_id = new.id
        and region.kind = 'image'
        and item.proposed_data ? 'assetId'
    loop
      select asset.* into v_asset
      from public.assets asset
      where asset.id = v_asset_id
      for update;

      if not found or v_asset.lifecycle = 'orphaned' then
        raise exception 'published image asset is unavailable' using errcode = 'PT409';
      end if;
      if v_asset.lifecycle = 'draft' and v_asset.owner_id is distinct from new.owner_id then
        raise exception 'draft image asset owner mismatch' using errcode = '42501';
      end if;
      if v_asset.lifecycle = 'draft' then
        update public.assets asset
        set lifecycle = 'published'
        where asset.id = v_asset_id;
      end if;
    end loop;
  elsif new.status = 'rejected' and old.status <> 'rejected' then
    update public.assets asset
    set lifecycle = 'orphaned'
    where asset.lifecycle = 'draft'
      and asset.owner_id = new.owner_id
      and asset.id in (
        select (item.proposed_data ->> 'assetId')::uuid
        from public.changeset_items item
        join public.content_regions region on region.id = item.region_id
        where item.changeset_id = new.id
          and region.kind = 'image'
          and item.proposed_data ? 'assetId'
        union
        select proposal.candidate_asset_id
        from public.image_proposals proposal
        where proposal.changeset_id = new.id
      );

    update public.image_proposals proposal
    set status = 'cancelled', decided_at = now()
    where proposal.changeset_id = new.id
      and proposal.status = 'pending';
  end if;

  return new;
end;
$$;

create trigger sync_changeset_asset_lifecycle_on_decision
  before update of status on public.changesets
  for each row
  when (old.status is distinct from new.status)
  execute function public.sync_changeset_asset_lifecycle();

revoke execute on function public.accept_image_proposal(
  uuid, uuid, integer, integer
) from public, anon, authenticated;
revoke execute on function public.cancel_image_proposal(
  uuid, uuid
) from public, anon, authenticated;
revoke execute on function public.sync_changeset_asset_lifecycle()
  from public, anon, authenticated;

grant execute on function public.accept_image_proposal(
  uuid, uuid, integer, integer
) to service_role;
grant execute on function public.cancel_image_proposal(
  uuid, uuid
) to service_role;
