-- Profile of each participant: display name and avatar path.
-- Rows are created by the admin script (service_role), never by the app.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 40),
  avatar_path text,
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Display name and avatar of each participant. Both read, each updates their own row.';

alter table public.profiles enable row level security;

-- Grants first, RLS second: anon gets nothing, authenticated can read and
-- update only the editable columns (not id or updated_at).
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_path) on public.profiles to authenticated;

create policy "Participants read every profile"
  on public.profiles for select
  to authenticated
  using (true);

create policy "Participants update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- updated_at busts the avatar cache: keep it right on every update.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
