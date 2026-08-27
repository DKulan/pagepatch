create type public.app_role as enum ('visitor', 'author');

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'visitor',
  display_name text not null default 'PagePatch visitor'
    check (char_length(display_name) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

create policy profiles_read_own
  on public.profiles
  for select
  to authenticated
  using (user_id = auth.uid());

grant select on public.profiles to authenticated;

create function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(coalesce(new.email, 'PagePatch visitor'), '@', 1)
    )
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger create_profile_after_auth_user
  after insert on auth.users
  for each row
  execute function public.create_profile_for_auth_user();

insert into public.profiles (user_id, display_name)
select
  id,
  coalesce(
    nullif(trim(raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(email, 'PagePatch visitor'), '@', 1)
  )
from auth.users
on conflict (user_id) do nothing;

revoke execute on function public.create_profile_for_auth_user()
  from public, anon, authenticated;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'pagepatch-assets',
  'pagepatch-assets',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy author_reads_own_private_assets
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'pagepatch-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1
      from public.profiles profile
      where profile.user_id = auth.uid()
        and profile.role = 'author'
    )
  );

create policy author_uploads_own_private_assets
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'pagepatch-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1
      from public.profiles profile
      where profile.user_id = auth.uid()
        and profile.role = 'author'
    )
  );

create policy author_deletes_own_private_assets
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'pagepatch-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1
      from public.profiles profile
      where profile.user_id = auth.uid()
        and profile.role = 'author'
    )
  );

comment on table public.profiles is
  'Application-owned authorization role. Client metadata is never authoritative.';
