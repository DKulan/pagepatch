alter table public.changesets
  add column restores_changeset_id uuid references public.changesets(id) on delete set null;

alter table public.changeset_items
  add column published_revision_id uuid references public.content_revisions(id) on delete restrict;

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id) on delete restrict,
  changeset_id uuid not null references public.changesets(id) on delete restrict,
  event_type text not null check (
    event_type in (
      'changeset.published',
      'changeset.rejected',
      'changeset.restore_created'
    )
  ),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index audit_events_changeset_created_idx
  on public.audit_events(changeset_id, created_at desc);

create function public.reject_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit events are immutable' using errcode = 'PT422';
end;
$$;

create trigger audit_events_are_immutable
  before update or delete on public.audit_events
  for each row
  execute function public.reject_audit_mutation();

revoke execute on function public.reject_audit_mutation()
  from public, anon, authenticated;

alter table public.audit_events enable row level security;
alter table public.audit_events force row level security;

create policy author_reads_own_audit_events
  on public.audit_events
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.changesets changeset
      where changeset.id = audit_events.changeset_id
        and changeset.owner_id = auth.uid()
    )
  );

grant select on public.audit_events to authenticated;

create function public.publish_changeset(
  p_changeset_id uuid,
  p_owner_id uuid,
  p_expected_draft_version integer,
  p_manifest_hash text
)
returns table (
  status public.changeset_status,
  published_at timestamptz,
  revision_count integer
)
language plpgsql
set search_path = ''
as $$
declare
  v_status public.changeset_status;
  v_draft_version integer;
  v_validation_result jsonb;
  v_published_at timestamptz := now();
  v_revision_count integer := 0;
  v_next_revision integer;
  v_new_revision_id uuid;
  v_restores_changeset_id uuid;
  item_record record;
begin
  if not exists (
    select 1
    from public.profiles profile
    where profile.user_id = p_owner_id
      and profile.role = 'author'
  ) then
    raise exception 'author role required' using errcode = '42501';
  end if;

  select
    changeset.status,
    changeset.draft_version,
    changeset.validation_result,
    changeset.restores_changeset_id
  into
    v_status,
    v_draft_version,
    v_validation_result,
    v_restores_changeset_id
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
  if coalesce((v_validation_result ->> 'valid')::boolean, false) is not true
    or v_validation_result ->> 'manifest_hash' is distinct from p_manifest_hash then
    raise exception 'validation manifest mismatch' using errcode = 'PT409';
  end if;
  if not exists (
    select 1
    from public.changeset_items item
    where item.changeset_id = p_changeset_id
  ) then
    raise exception 'cannot publish an empty changeset' using errcode = 'PT422';
  end if;

  perform region.id
  from public.content_regions region
  join public.changeset_items item on item.region_id = region.id
  where item.changeset_id = p_changeset_id
  order by region.id
  for update;

  if exists (
    select 1
    from public.changeset_items item
    join public.content_regions region on region.id = item.region_id
    where item.changeset_id = p_changeset_id
      and item.base_revision_id <> region.current_revision_id
  ) then
    raise exception 'published revision conflict' using errcode = 'PT409';
  end if;

  for item_record in
    select
      item.id as item_id,
      item.region_id,
      item.proposed_data,
      region.region_key
    from public.changeset_items item
    join public.content_regions region on region.id = item.region_id
    where item.changeset_id = p_changeset_id
    order by item.region_id
  loop
    select coalesce(max(revision.revision_number), 0) + 1
    into v_next_revision
    from public.content_revisions revision
    where revision.region_id = item_record.region_id;

    insert into public.content_revisions (
      region_id,
      revision_number,
      data,
      change_note,
      created_by
    ) values (
      item_record.region_id,
      v_next_revision,
      item_record.proposed_data,
      'Published from changeset ' || p_changeset_id::text,
      p_owner_id
    )
    returning id into v_new_revision_id;

    update public.content_regions region
    set current_revision_id = v_new_revision_id
    where region.id = item_record.region_id;

    update public.changeset_items item
    set published_revision_id = v_new_revision_id
    where item.id = item_record.item_id;

    v_revision_count := v_revision_count + 1;
  end loop;

  v_status := 'published';
  update public.changesets changeset
  set
    status = v_status,
    draft_version = v_draft_version + 1,
    published_at = v_published_at
  where changeset.id = p_changeset_id;

  insert into public.audit_events (
    actor_id,
    changeset_id,
    event_type,
    metadata
  ) values (
    p_owner_id,
    p_changeset_id,
    'changeset.published',
    jsonb_build_object(
      'manifest_hash', p_manifest_hash,
      'revision_count', v_revision_count,
      'restores_changeset_id', v_restores_changeset_id
    )
  );

  return query select v_status, v_published_at, v_revision_count;
end;
$$;

create function public.reject_changeset(
  p_changeset_id uuid,
  p_owner_id uuid,
  p_expected_draft_version integer
)
returns table (
  status public.changeset_status,
  rejected_at timestamptz
)
language plpgsql
set search_path = ''
as $$
declare
  v_status public.changeset_status;
  v_previous_status public.changeset_status;
  v_draft_version integer;
  v_rejected_at timestamptz := now();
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
  if v_status not in ('draft', 'ready') then
    raise exception 'changeset cannot be rejected from this state' using errcode = 'PT412';
  end if;
  if v_draft_version <> p_expected_draft_version then
    raise exception 'changeset version conflict' using errcode = 'PT409';
  end if;

  v_previous_status := v_status;
  v_status := 'rejected';
  update public.changesets changeset
  set
    status = v_status,
    draft_version = v_draft_version + 1,
    rejected_at = v_rejected_at
  where changeset.id = p_changeset_id;

  insert into public.audit_events (
    actor_id,
    changeset_id,
    event_type,
    metadata
  ) values (
    p_owner_id,
    p_changeset_id,
    'changeset.rejected',
    jsonb_build_object('previous_status', v_previous_status)
  );

  return query select v_status, v_rejected_at;
end;
$$;

create function public.create_restore_changeset(
  p_source_changeset_id uuid,
  p_owner_id uuid
)
returns table (
  changeset_id uuid,
  status public.changeset_status,
  draft_version integer
)
language plpgsql
set search_path = ''
as $$
declare
  v_source_title text;
  v_new_changeset_id uuid;
  v_item_count integer := 0;
  source_item record;
begin
  if not exists (
    select 1
    from public.profiles profile
    where profile.user_id = p_owner_id
      and profile.role = 'author'
  ) then
    raise exception 'author role required' using errcode = '42501';
  end if;

  select source.title
  into v_source_title
  from public.changesets source
  where source.id = p_source_changeset_id
    and source.owner_id = p_owner_id
    and source.status = 'published'
  for update;

  if not found then
    raise exception 'published source changeset not found' using errcode = 'PT404';
  end if;

  perform region.id
  from public.content_regions region
  join public.changeset_items item on item.region_id = region.id
  where item.changeset_id = p_source_changeset_id
  order by region.id
  for update;

  insert into public.changesets (
    owner_id,
    title,
    summary,
    status,
    draft_version,
    restores_changeset_id
  ) values (
    p_owner_id,
    left('Restore: ' || v_source_title, 80),
    'Restore the published regions to their values immediately before the source publication.',
    'draft',
    1,
    p_source_changeset_id
  )
  returning id into v_new_changeset_id;

  for source_item in
    select
      item.region_id,
      item.base_revision_id,
      region.current_revision_id,
      old_revision.data as restore_data
    from public.changeset_items item
    join public.content_regions region on region.id = item.region_id
    join public.content_revisions old_revision on old_revision.id = item.base_revision_id
    where item.changeset_id = p_source_changeset_id
    order by item.region_id
  loop
    insert into public.changeset_items (
      changeset_id,
      region_id,
      base_revision_id,
      proposed_data,
      item_version
    ) values (
      v_new_changeset_id,
      source_item.region_id,
      source_item.current_revision_id,
      source_item.restore_data,
      1
    );
    v_item_count := v_item_count + 1;
  end loop;

  if v_item_count = 0 then
    raise exception 'source changeset has no items' using errcode = 'PT422';
  end if;

  insert into public.audit_events (
    actor_id,
    changeset_id,
    event_type,
    metadata
  ) values (
    p_owner_id,
    v_new_changeset_id,
    'changeset.restore_created',
    jsonb_build_object('source_changeset_id', p_source_changeset_id)
  );

  return query select v_new_changeset_id, 'draft'::public.changeset_status, 1;
end;
$$;

revoke execute on function public.publish_changeset(
  uuid, uuid, integer, text
) from public, anon, authenticated;
revoke execute on function public.reject_changeset(
  uuid, uuid, integer
) from public, anon, authenticated;
revoke execute on function public.create_restore_changeset(
  uuid, uuid
) from public, anon, authenticated;

grant execute on function public.publish_changeset(
  uuid, uuid, integer, text
) to service_role;
grant execute on function public.reject_changeset(
  uuid, uuid, integer
) to service_role;
grant execute on function public.create_restore_changeset(
  uuid, uuid
) to service_role;
