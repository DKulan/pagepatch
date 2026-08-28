create or replace function public.accept_image_proposal(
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

  with superseded as (
    update public.image_proposals proposal
    set status = 'cancelled', decided_at = now()
    where proposal.id <> p_proposal_id
      and proposal.owner_id = p_owner_id
      and proposal.changeset_id = v_proposal.changeset_id
      and proposal.region_id = v_proposal.region_id
      and proposal.status in ('pending', 'accepted')
    returning proposal.candidate_asset_id
  )
  update public.assets asset
  set lifecycle = 'orphaned'
  where asset.id in (select superseded.candidate_asset_id from superseded)
    and asset.owner_id = p_owner_id
    and asset.lifecycle = 'draft';

  return query
  select
    'accepted'::public.image_proposal_status,
    v_stage.item_version,
    v_stage.draft_version;
end;
$$;

create or replace function public.sync_changeset_asset_lifecycle()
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

    with superseded as (
      update public.image_proposals proposal
      set status = 'cancelled', decided_at = now()
      where proposal.changeset_id = new.id
        and proposal.status in ('pending', 'accepted')
        and not exists (
          select 1
          from public.changeset_items item
          join public.content_regions region on region.id = item.region_id
          where item.changeset_id = new.id
            and region.kind = 'image'
            and item.proposed_data ? 'assetId'
            and (item.proposed_data ->> 'assetId')::uuid = proposal.candidate_asset_id
        )
      returning proposal.candidate_asset_id
    )
    update public.assets asset
    set lifecycle = 'orphaned'
    where asset.id in (select superseded.candidate_asset_id from superseded)
      and asset.owner_id = new.owner_id
      and asset.lifecycle = 'draft';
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
