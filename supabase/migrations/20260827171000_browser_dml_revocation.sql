-- Browser clients read through RLS but never receive direct application-table DML.
-- Draft mutations and decisions must cross the reauthorizing same-origin server layer.
revoke insert, update, delete, truncate
on all tables in schema public
from anon, authenticated;
