-- Write limit (GDEV-111): each participant writes at most 30 times a minute,
-- new messages and edits counted together. Against a script or a stuck key
-- flooding the conversations, not against a person typing fast.
-- See content/docs/securite.mdx.

-- The writes of the last minute, one row each. Private: no API access.
create table private.message_writes (
  participant_id uuid not null references auth.users (id) on delete cascade,
  written_at timestamptz not null default clock_timestamp()
);

-- Never through the API, even if a grant on the schema changes one day.
revoke all on private.message_writes from anon, authenticated;
alter table private.message_writes enable row level security;

-- The count reads one participant's recent rows: this index keeps it to them.
create index message_writes_participant_written_idx
  on private.message_writes (participant_id, written_at);

create function private.message_write_limit()
returns integer
language sql
immutable
set search_path = ''
as $$ select 30 $$;

-- BEFORE INSERT on messages (a new message) and on message_versions (an
-- edit keeps the previous body there). security definer: participants have
-- no right on the log. A write by the service_role key (no auth.uid(), the
-- admin script) is not counted.
create function private.limit_message_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  writer uuid := auth.uid();
  since timestamptz := clock_timestamp() - interval '1 minute';
begin
  if writer is null then
    return new;
  end if;

  -- One participant's writes go one at a time, so two at once cannot both
  -- pass as the 30th.
  perform pg_advisory_xact_lock(hashtext('message_writes:' || writer::text));

  -- Forget what is older than a minute: the log stays tiny.
  delete from private.message_writes where participant_id = writer and written_at < since;

  if (select count(*) from private.message_writes where participant_id = writer)
     >= private.message_write_limit() then
    -- A code of Vex's own (class VX): the Server Actions translate it.
    raise exception 'too many writes' using errcode = 'VX429';
  end if;

  insert into private.message_writes (participant_id) values (writer);
  return new;
end;
$$;

create trigger messages_limit_writes
  before insert on public.messages
  for each row execute function private.limit_message_writes();

create trigger message_versions_limit_writes
  before insert on public.message_versions
  for each row execute function private.limit_message_writes();

revoke execute on function private.message_write_limit() from public;
revoke execute on function private.limit_message_writes() from public;
