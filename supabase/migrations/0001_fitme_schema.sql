-- FitMe: one generic document table (mirrors the app's document store), admins and member profiles
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz default now());
create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade, phone text, name text, created_at timestamptz default now());
create table if not exists public.docs (
  path text primary key,
  coll text not null,
  doc_id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists docs_coll_idx on public.docs (coll);

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
-- the very first person to log in becomes the owner/coach admin
create or replace function public.claim_first_admin() returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from public.admins) then insert into public.admins(user_id) values (auth.uid()); return true; end if;
  return false;
end $$;
revoke all on function public.claim_first_admin() from public, anon;
grant execute on function public.claim_first_admin() to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.docs enable row level security;

create policy admins_read on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy profiles_self_rw on public.profiles for all to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- read rules
create policy docs_read on public.docs for select to authenticated using (
  coll = 'data/users/' || auth.uid()::text
  or coll in ('coaches','sessions','bookings')
  or (coll in ('chats','members') and (doc_id = auth.uid()::text or public.is_admin()))
);
-- write rules (insert / update / delete)
create policy docs_insert on public.docs for insert to authenticated with check (
  (coll = 'data/users/' || auth.uid()::text and path = coll || '/' || doc_id)
  or (coll in ('coaches','sessions') and public.is_admin())
  or (coll in ('bookings','chats','members') and path = coll || '/' || doc_id and (doc_id = auth.uid()::text or public.is_admin()))
);
create policy docs_update on public.docs for update to authenticated using (
  coll = 'data/users/' || auth.uid()::text
  or (coll in ('coaches','sessions') and public.is_admin())
  or (coll in ('bookings','chats','members') and (doc_id = auth.uid()::text or public.is_admin()))
) with check (
  (coll = 'data/users/' || auth.uid()::text and path = coll || '/' || doc_id)
  or (coll in ('coaches','sessions') and public.is_admin())
  or (coll in ('bookings','chats','members') and path = coll || '/' || doc_id and (doc_id = auth.uid()::text or public.is_admin()))
);
create policy docs_delete on public.docs for delete to authenticated using (
  coll = 'data/users/' || auth.uid()::text
  or (coll in ('coaches','sessions') and public.is_admin())
  or (coll in ('bookings','chats','members') and (doc_id = auth.uid()::text or public.is_admin()))
);

alter publication supabase_realtime add table public.docs;
