-- Read state (GDEV-99): when each participant last read a conversation.
-- "Unread" and "Lu" are computed from it, never stored.

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  participant_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  last_read_at timestamptz not null default clock_timestamp(),
  primary key (conversation_id, participant_id)
);

comment on table public.conversation_reads is
  'When each participant last read a conversation. Written by mark_conversation_read().';

-- Rows are written through mark_conversation_read() only: participants may
-- read them, never set a time themselves.
revoke all on public.conversation_reads from anon, authenticated;
grant select on public.conversation_reads to authenticated;

alter table public.conversation_reads enable row level security;

-- Both participants read both rows: the author needs the other's to show "Lu".
create policy "Participants read the read rows of the conversations they see"
  on public.conversation_reads for select
  to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id));

-- Live "Lu": the other's read reaches the author through Realtime.
alter publication supabase_realtime add table public.conversation_reads;

-- ---------------------------------------------------------------------------
-- mark_conversation_read
-- ---------------------------------------------------------------------------

-- security definer, because participants have no write right on the table:
-- the function checks visibility itself, and only ever writes the caller's
-- own row, at the server's time.
create function public.mark_conversation_read(conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.conversations c
    where c.id = mark_conversation_read.conversation_id
      and (c.owner_id = auth.uid() or private.is_responder())
  ) then
    raise exception 'conversation not found' using errcode = 'insufficient_privilege';
  end if;

  -- clock_timestamp(), not now(): later than the messages of the same
  -- transaction, so a read always covers what was there when it ran.
  insert into public.conversation_reads as r (conversation_id, participant_id, last_read_at)
  values (mark_conversation_read.conversation_id, auth.uid(), clock_timestamp())
  on conflict on constraint conversation_reads_pkey
    do update set last_read_at = excluded.last_read_at
    -- The page marks every 30 s while visible. Moving the read only when
    -- the other wrote since keeps unread and "Lu" the same, and spares
    -- every subscriber a Realtime event (and a reload) per tick.
    where exists (
      select 1 from public.messages m
      where m.conversation_id = r.conversation_id
        and m.author_id <> r.participant_id
        and m.created_at > r.last_read_at
    );
end;
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Computed: unread, and the count to answer
-- ---------------------------------------------------------------------------

-- A computed field: PostgREST selects it like a column ("id, unread").
-- Unread when the other wrote a message after the caller's last read, or
-- when the caller never read it. The caller's own messages never count.
create function public.unread(conversation public.conversations)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
    where m.conversation_id = conversation.id
      and m.author_id <> auth.uid()
      and m.created_at > coalesce(
        (select r.last_read_at from public.conversation_reads r
         where r.conversation_id = conversation.id and r.participant_id = auth.uid()),
        '-infinity'
      )
  );
$$;

-- The conversations waiting for a reply, among those the caller sees: for
-- the responder's badge. Runs under RLS (security invoker).
create function public.count_to_answer()
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from public.conversations
  where last_message_author_id = owner_id;
$$;

revoke execute on function public.count_to_answer() from public, anon;
grant execute on function public.count_to_answer() to authenticated;
