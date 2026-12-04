-- The typing signal travels on a private Broadcast channel per conversation,
-- "typing:<conversation id>". It is never stored: Realtime only reads
-- realtime.messages under RLS to decide who may join (select) and who may
-- send (insert). See https://supabase.com/docs/guides/realtime/authorization

-- The conversation a typing topic names, or null for any other topic. Never
-- raises: a malformed topic is refused, not an error.
create function private.typing_conversation_id(topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when topic ~ '^typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then substr(topic, length('typing:') + 1)::uuid
  end;
$$;

grant execute on function private.typing_conversation_id(text) to authenticated;

-- The subqueries run under the conversations policy: only the user who owns
-- the conversation and the responder see it, so only they pass.
create policy "Participants join the typing channel of their conversations"
  on realtime.messages for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1 from public.conversations c
      where c.id = private.typing_conversation_id((select realtime.topic()))
    )
  );

create policy "Participants send on the typing channel of their conversations"
  on realtime.messages for insert
  to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1 from public.conversations c
      where c.id = private.typing_conversation_id((select realtime.topic()))
    )
  );
