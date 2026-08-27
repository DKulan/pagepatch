-- Keep the server-only Supabase client independent of platform default-privilege changes.
-- RLS bypass alone does not grant table DML; immutable-history triggers still apply.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
