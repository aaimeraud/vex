-- A participant edits their own messages, as often as they like. Each edit
-- keeps the previous body in message_versions, which both participants read.
-- An edit is not a new message: it never moves the conversation in the lists,
-- never changes whose turn it is, and never touches what was read.

alter table public.messages add column edited_at timestamptz;

comment on column public.messages.edited_at is
  'When the body was last edited; null if never. Set by the trigger only.';

-- ---------------------------------------------------------------------------
-- Earlier versions
-- ---------------------------------------------------------------------------

create table public.message_versions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  -- The body as it was before an edit: raw Markdown, never HTML.
  body text not null,
  -- When the edit replaced this body: orders the versions, newest first.
  replaced_at timestamptz not null default now()
);

comment on table public.message_versions is
  'The earlier bodies of an edited message. Written by the edit trigger only.';

create index message_versions_message_replaced_idx
  on public.message_versions (message_id, replaced_at desc);

alter table public.message_versions enable row level security;

-- Read only: no insert, update or delete right, so only the trigger writes.
revoke all on public.message_versions from anon, authenticated;
grant select on public.message_versions to authenticated;

-- Visible when its message is: the subquery runs under the messages policy.
create policy "Participants read the versions of the messages they see"
  on public.message_versions for select
  to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id));

-- ---------------------------------------------------------------------------
-- Editing
-- ---------------------------------------------------------------------------

-- The body only: the author, the conversation and the dates cannot change.
grant update (body) on public.messages to authenticated;

create policy "Authors edit their own messages in the conversations they see"
  on public.messages for update
  to authenticated
  using (
    author_id = (select auth.uid())
    and exists (select 1 from public.conversations c where c.id = conversation_id)
  )
  with check (author_id = (select auth.uid()));

-- Before the update, so edited_at lands in the same row. security definer:
-- participants have no right on message_versions, and must not need one.
-- It touches nothing on the conversation: no last_message_*, no archive.
create function private.on_message_edited()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Saving the same text is not an edit.
  if new.body is not distinct from old.body then
    return new;
  end if;

  insert into public.message_versions (message_id, body)
  values (old.id, old.body);

  new.edited_at := now();
  return new;
end;
$$;

create trigger messages_keep_versions
  before update of body on public.messages
  for each row execute function private.on_message_edited();
