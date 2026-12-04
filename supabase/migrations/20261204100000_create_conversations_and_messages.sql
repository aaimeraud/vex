-- Conversations of the user and their messages (GDEV-95).
-- The user opens conversations; the responder reads them all and replies.

-- ---------------------------------------------------------------------------
-- Role helper
-- ---------------------------------------------------------------------------

-- Kept out of the API schema: `private` is not exposed by PostgREST.
create schema if not exists private;
grant usage on schema private to authenticated;

-- The responder role lives in app_metadata, which only service_role writes.
create function private.is_responder()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'responder', false);
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null
    check (char_length(btrim(title)) >= 1 and char_length(title) <= 100)
    -- The name of the empty screen, never a title: see titleFromMessage().
    check (lower(regexp_replace(btrim(title), '\s+', ' ', 'g')) <> 'nouvelle conversation'),
  created_at timestamptz not null default now(),
  -- Kept by the trigger below: sorts the lists and tells whose turn it is.
  last_message_at timestamptz not null default now(),
  last_message_author_id uuid references auth.users (id) on delete set null
);

comment on table public.conversations is
  'A conversation opened by the user. Never empty: see create_conversation().';

create index conversations_owner_last_message_idx
  on public.conversations (owner_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Raw Markdown, never HTML.
  body text not null
    check (char_length(btrim(body, E' \t\n\r')) >= 1 and char_length(body) <= 10000),
  created_at timestamptz not null default now()
);

comment on table public.messages is 'A message of a conversation, as raw Markdown.';

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------------

-- Grants first: anon gets nothing; authenticated may only fill the columns a
-- participant chooses (title, conversation and body). Ids, owners, authors and
-- dates come from defaults, so they cannot be forged.
revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;
grant insert (title) on public.conversations to authenticated;
grant insert (conversation_id, body) on public.messages to authenticated;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "The user reads her conversations, the responder reads all"
  on public.conversations for select
  to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_responder()));

create policy "Only the user opens conversations"
  on public.conversations for insert
  to authenticated
  with check (owner_id = (select auth.uid()) and not (select private.is_responder()));

-- A message is visible when its conversation is: the subquery runs under the
-- conversations policy above.
create policy "Participants read the messages of the conversations they see"
  on public.messages for select
  to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id));

create policy "Participants write their own messages in the conversations they see"
  on public.messages for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.conversations c where c.id = conversation_id)
  );

-- ---------------------------------------------------------------------------
-- Last message
-- ---------------------------------------------------------------------------

-- security definer: participants have no update right on conversations, yet
-- each new message must move it up the lists.
create function private.on_message_inserted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_message_author_id = new.author_id
  where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_update_conversation
  after insert on public.messages
  for each row execute function private.on_message_inserted();

-- ---------------------------------------------------------------------------
-- Never empty
-- ---------------------------------------------------------------------------

-- Checked at commit (deferred), so create_conversation() can insert the
-- conversation, then its first message, in the same transaction.
create function private.ensure_conversation_has_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.messages where conversation_id = new.id)
     and exists (select 1 from public.conversations where id = new.id) then
    raise exception 'A conversation needs at least one message'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create constraint trigger conversations_not_empty
  after insert on public.conversations
  deferrable initially deferred
  for each row execute function private.ensure_conversation_has_message();

-- ---------------------------------------------------------------------------
-- create_conversation
-- ---------------------------------------------------------------------------

-- Creates the conversation and its first message in one transaction.
-- security invoker (the default): RLS applies to both inserts.
create function public.create_conversation(title text, body text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.conversations (title)
  values (create_conversation.title)
  returning id into new_id;

  insert into public.messages (conversation_id, body)
  values (new_id, create_conversation.body);

  return new_id;
end;
$$;

revoke execute on function public.create_conversation(text, text) from public, anon;
grant execute on function public.create_conversation(text, text) to authenticated;
