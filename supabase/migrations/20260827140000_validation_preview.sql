alter table public.changesets
  add column draft_version integer not null default 0
    check (draft_version >= 0);

create index changesets_owner_status_idx
  on public.changesets(owner_id, status, updated_at desc);

comment on column public.changesets.draft_version is
  'Compare-and-swap version serializing draft edits and validation transitions.';

create function public.stage_changeset_item(
  p_changeset_id uuid,
  p_owner_id uuid,
  p_expected_draft_version integer,
  p_region_id uuid,
  p_base_revision_id uuid,
  p_expected_item_version integer,
  p_proposed_data jsonb
)
returns table (item_version integer, draft_version integer)
language plpgsql
set search_path = ''
as $$
declare
  v_status public.changeset_status;
  v_draft_version integer;
  v_current_revision_id uuid;
  v_is_editable boolean;
  v_constraints jsonb;
  v_item_id uuid;
  v_existing_item_version integer;
  v_next_item_version integer;
begin
  if not exists (
    select 1
    from public.profiles profile
    where profile.user_id = p_owner_id
      and profile.role = 'author'
  ) then
    raise exception 'author role required' using errcode = '42501';
  end if;

  select changeset.status, changeset.draft_version
  into v_status, v_draft_version
  from public.changesets changeset
  where changeset.id = p_changeset_id
    and changeset.owner_id = p_owner_id
  for update;

  if not found then
    raise exception 'changeset not found' using errcode = 'PT404';
  end if;
  if v_status <> 'draft' then
    raise exception 'changeset is not draft' using errcode = 'PT412';
  end if;
  if v_draft_version <> p_expected_draft_version then
    raise exception 'changeset version conflict' using errcode = 'PT409';
  end if;

  select region.current_revision_id, region.is_editable, region.constraints
  into v_current_revision_id, v_is_editable, v_constraints
  from public.content_regions region
  where region.id = p_region_id
  for share;

  if not found then
    raise exception 'content region not found' using errcode = 'PT404';
  end if;
  if not v_is_editable then
    raise exception 'content region is not editable' using errcode = 'PT422';
  end if;
  if coalesce((v_constraints ->> 'protectedAudience')::boolean, false) then
    raise exception 'protected audience' using errcode = 'PT422';
  end if;
  if v_current_revision_id <> p_base_revision_id then
    raise exception 'published revision conflict' using errcode = 'PT409';
  end if;

  select item.id, item.item_version
  into v_item_id, v_existing_item_version
  from public.changeset_items item
  where item.changeset_id = p_changeset_id
    and item.region_id = p_region_id
  for update;

  if found then
    if p_expected_item_version <> v_existing_item_version then
      raise exception 'draft item version conflict' using errcode = 'PT409';
    end if;

    v_next_item_version := v_existing_item_version + 1;
    update public.changeset_items item
    set
      base_revision_id = p_base_revision_id,
      proposed_data = p_proposed_data,
      item_version = v_next_item_version
    where item.id = v_item_id;
  else
    if p_expected_item_version <> 0 then
      raise exception 'draft item does not exist' using errcode = 'PT409';
    end if;

    v_next_item_version := 1;
    insert into public.changeset_items (
      changeset_id,
      region_id,
      base_revision_id,
      proposed_data,
      item_version
    ) values (
      p_changeset_id,
      p_region_id,
      p_base_revision_id,
      p_proposed_data,
      v_next_item_version
    );
  end if;

  v_draft_version := v_draft_version + 1;
  update public.changesets changeset
  set
    draft_version = v_draft_version,
    validation_result = null,
    validated_at = null
  where changeset.id = p_changeset_id;

  return query select v_next_item_version, v_draft_version;
end;
$$;

create function public.store_changeset_validation(
  p_changeset_id uuid,
  p_owner_id uuid,
  p_expected_draft_version integer,
  p_valid boolean,
  p_validation_result jsonb
)
returns table (status public.changeset_status, draft_version integer)
language plpgsql
set search_path = ''
as $$
declare
  v_status public.changeset_status;
  v_draft_version integer;
begin
  if not exists (
    select 1
    from public.profiles profile
    where profile.user_id = p_owner_id
      and profile.role = 'author'
  ) then
    raise exception 'author role required' using errcode = '42501';
  end if;

  select changeset.status, changeset.draft_version
  into v_status, v_draft_version
  from public.changesets changeset
  where changeset.id = p_changeset_id
    and changeset.owner_id = p_owner_id
  for update;

  if not found then
    raise exception 'changeset not found' using errcode = 'PT404';
  end if;
  if v_status <> 'draft' then
    raise exception 'changeset is not draft' using errcode = 'PT412';
  end if;
  if v_draft_version <> p_expected_draft_version then
    raise exception 'changeset version conflict' using errcode = 'PT409';
  end if;
  if jsonb_typeof(p_validation_result) <> 'object'
    or coalesce((p_validation_result ->> 'valid')::boolean, not p_valid) <> p_valid then
    raise exception 'validation result does not match transition' using errcode = 'PT422';
  end if;

  if p_valid then
    if not exists (
      select 1
      from public.changeset_items item
      where item.changeset_id = p_changeset_id
    ) then
      raise exception 'empty changeset cannot become ready' using errcode = 'PT422';
    end if;
    if exists (
      select 1
      from public.changeset_items item
      join public.content_regions region on region.id = item.region_id
      where item.changeset_id = p_changeset_id
        and (
          item.base_revision_id <> region.current_revision_id
          or not region.is_editable
          or coalesce((region.constraints ->> 'protectedAudience')::boolean, false)
        )
    ) then
      raise exception 'changeset base or region conflict' using errcode = 'PT409';
    end if;

    v_status := 'ready';
    v_draft_version := v_draft_version + 1;
  end if;

  update public.changesets changeset
  set
    status = v_status,
    draft_version = v_draft_version,
    validation_result = p_validation_result,
    validated_at = now()
  where changeset.id = p_changeset_id;

  return query select v_status, v_draft_version;
end;
$$;

create function public.reopen_stale_changeset(
  p_changeset_id uuid,
  p_owner_id uuid,
  p_expected_draft_version integer,
  p_validation_result jsonb
)
returns table (status public.changeset_status, draft_version integer)
language plpgsql
set search_path = ''
as $$
declare
  v_status public.changeset_status;
  v_draft_version integer;
begin
  if not exists (
    select 1
    from public.profiles profile
    where profile.user_id = p_owner_id
      and profile.role = 'author'
  ) then
    raise exception 'author role required' using errcode = '42501';
  end if;

  select changeset.status, changeset.draft_version
  into v_status, v_draft_version
  from public.changesets changeset
  where changeset.id = p_changeset_id
    and changeset.owner_id = p_owner_id
  for update;

  if not found then
    raise exception 'changeset not found' using errcode = 'PT404';
  end if;
  if v_status <> 'ready' then
    raise exception 'changeset is not ready' using errcode = 'PT412';
  end if;
  if v_draft_version <> p_expected_draft_version then
    raise exception 'changeset version conflict' using errcode = 'PT409';
  end if;
  if jsonb_typeof(p_validation_result) <> 'object'
    or coalesce((p_validation_result ->> 'valid')::boolean, true) then
    raise exception 'stale validation result must be invalid' using errcode = 'PT422';
  end if;
  if not exists (
    select 1
    from public.changeset_items item
    join public.content_regions region on region.id = item.region_id
    where item.changeset_id = p_changeset_id
      and item.base_revision_id <> region.current_revision_id
  ) then
    raise exception 'ready changeset is not stale' using errcode = 'PT412';
  end if;

  v_status := 'draft';
  v_draft_version := v_draft_version + 1;
  update public.changesets changeset
  set
    status = v_status,
    draft_version = v_draft_version,
    validation_result = p_validation_result,
    validated_at = now()
  where changeset.id = p_changeset_id;

  return query select v_status, v_draft_version;
end;
$$;

revoke execute on function public.stage_changeset_item(
  uuid, uuid, integer, uuid, uuid, integer, jsonb
) from public, anon, authenticated;
revoke execute on function public.store_changeset_validation(
  uuid, uuid, integer, boolean, jsonb
) from public, anon, authenticated;
revoke execute on function public.reopen_stale_changeset(
  uuid, uuid, integer, jsonb
) from public, anon, authenticated;

grant execute on function public.stage_changeset_item(
  uuid, uuid, integer, uuid, uuid, integer, jsonb
) to service_role;
grant execute on function public.store_changeset_validation(
  uuid, uuid, integer, boolean, jsonb
) to service_role;
grant execute on function public.reopen_stale_changeset(
  uuid, uuid, integer, jsonb
) to service_role;
