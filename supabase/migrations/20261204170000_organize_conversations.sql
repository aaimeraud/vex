-- Organizing conversations (GDEV-104). Both participants rename; the user
-- also archives, unarchives and deletes her own conversations. Any new
-- message unarchives.

alter table public.conversations add column archived_at timestamptz;

comment on column public.conversations.archived_at is
  'When the user archived the conversation; null if it is in her main list.';

-- ---------------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------------

-- The title and the archive only: owner, dates and last message stay out of
-- reach. The title keeps its check constraints (1 to 100 characters).
grant update (title, archived_at) on public.conversations to authenticated;
grant delete on public.conversations to authenticated;

create policy "The user organizes her conversations"
  on public.conversations for update
  to authenticated
  using (owner_id = (select auth.uid()) and not (select private.is_responder()))
  with check (owner_id = (select auth.uid()) and not (select private.is_responder()));

create policy "The responder renames conversations"
  on public.conversations for update
  to authenticated
  using ((select private.is_responder()))
  with check ((select private.is_responder()));

create policy "The user deletes her conversations"
  on public.conversations for delete
  to authenticated
  using (owner_id = (select auth.uid()) and not (select private.is_responder()));

-- A policy cannot compare a column before and after the update: this trigger
-- keeps the archive to the user. It only judges direct API writes
-- (current_user = authenticated): the message trigger below runs as its
-- definer, with the responder's JWT still set, and must unarchive.
-- Caution: any future security definer function that updates conversations
-- skips this guard too, and must check the role itself.
create function private.guard_conversation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.archived_at is distinct from old.archived_at
     and current_user = 'authenticated'
     and (select private.is_responder()) then
    raise exception 'only the user archives her conversations'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger conversations_guard_archive
  before update of archived_at on public.conversations
  for each row execute function private.guard_conversation_update();

-- ---------------------------------------------------------------------------
-- A new message unarchives
-- ---------------------------------------------------------------------------

-- Same trigger as before (last message, unhide), plus archived_at: any new
-- message, hers or a follow-up of the responder, brings the conversation
-- back to her main list. Runs as the definer: the responder's message must
-- unarchive too, which the guard above would refuse him.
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
      last_message_author_id = new.author_id,
      archived_at = null
  where id = new.conversation_id
  returning owner_id into owner;

  if new.author_id = owner then
    delete from public.hidden_conversations where conversation_id = new.conversation_id;
  end if;
  return new;
end;
$$;
