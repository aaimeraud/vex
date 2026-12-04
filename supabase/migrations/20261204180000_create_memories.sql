-- The responder's memory (GDEV-103): one private Markdown note per user,
-- beside every conversation of the admin view. The user never reads it, nor
-- learns that it exists: RLS keeps the whole table to the responder.

create table public.memories (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Characters, as PostgreSQL counts them (code points).
  content text not null default '' check (char_length(content) <= 50000),
  updated_at timestamptz not null default now()
);

comment on table public.memories is
  'The responder''s private note about a user. Never readable by the user.';

alter table public.memories enable row level security;

-- Created on the first save by an upsert (insert ... on conflict update).
-- PostgREST's upsert sets every column it sends, the key included, so the
-- update grant covers user_id too; updated_at stays the trigger's. No
-- delete: emptying the note is enough.
revoke all on public.memories from anon, authenticated;
grant select on public.memories to authenticated;
grant insert (user_id, content), update (user_id, content) on public.memories to authenticated;

create policy "The responder reads his memories"
  on public.memories for select
  to authenticated
  using ((select private.is_responder()));

create policy "The responder creates a memory"
  on public.memories for insert
  to authenticated
  with check ((select private.is_responder()));

create policy "The responder updates his memories"
  on public.memories for update
  to authenticated
  using ((select private.is_responder()))
  with check ((select private.is_responder()));

-- « Enregistrée à HH:MM » reads updated_at: kept right on every save.
create trigger memories_set_updated_at
  before update on public.memories
  for each row execute function public.set_updated_at();
