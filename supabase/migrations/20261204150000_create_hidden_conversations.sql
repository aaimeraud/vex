-- The responder hides an answered conversation to lighten his inbox. A table
-- of its own, not a column on conversations: the user reads every column of
-- her conversations, and must never learn that one is hidden. Here, RLS
-- keeps the whole table to the responder.

create table public.hidden_conversations (
  conversation_id uuid primary key references public.conversations (id) on delete cascade,
  hidden_at timestamptz not null default now()
);

alter table public.hidden_conversations enable row level security;

-- Hide (insert) or show (delete): a row never changes.
revoke all on public.hidden_conversations from anon, authenticated;
grant select, delete on public.hidden_conversations to authenticated;
grant insert (conversation_id) on public.hidden_conversations to authenticated;

create policy "The responder reads the hidden conversations"
  on public.hidden_conversations for select
  to authenticated
  using ((select private.is_responder()));

-- Only an answered conversation: the last message is not the user's. The
-- Server Action checks it too, with a clearer message.
create policy "The responder hides answered conversations"
  on public.hidden_conversations for insert
  to authenticated
  with check (
    (select private.is_responder())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and c.last_message_author_id is distinct from c.owner_id
    )
  );

create policy "The responder shows hidden conversations again"
  on public.hidden_conversations for delete
  to authenticated
  using ((select private.is_responder()));

-- ---------------------------------------------------------------------------
-- A message from the user unhides
-- ---------------------------------------------------------------------------

-- The insert trigger of messages already moves the conversation up the
-- lists; it now also unhides it when the user writes. security definer: the
-- user has no right on hidden_conversations, and must not need one.
create or replace function private.on_message_inserted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_message_author_id = new.author_id
  where id = new.conversation_id
  returning owner_id into owner;

  if new.author_id = owner then
    delete from public.hidden_conversations where conversation_id = new.conversation_id;
  end if;
  return new;
end;
$$;
