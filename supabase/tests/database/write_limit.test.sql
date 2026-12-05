-- The write limit: 30 writes a minute for each participant, new messages and
-- edits counted together. Camille is a user, Léo the responder.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test', '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test', '{"role": "user"}', 'authenticated', 'authenticated');

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', case who when 'leo' then '11111111-1111-1111-1111-111111111111'
                    else '22222222-2222-2222-2222-222222222222' end,
    'role', 'authenticated',
    'app_metadata', json_build_object('role', case who when 'leo' then 'responder' else 'user' end)
  )::text, true);
$$;
grant execute on function pg_temp.act_as(text) to authenticated;

-- Writes `count` messages in the conversation, as the caller.
create function pg_temp.send(conversation uuid, count integer) returns void language plpgsql as $$
begin
  for i in 1..count loop
    insert into public.messages (conversation_id, body) values (conversation, 'encore ' || i);
  end loop;
end;
$$;
grant execute on function pg_temp.send(uuid, integer) to authenticated;

-- Edits the caller's first message `count` times.
create function pg_temp.edit(conversation uuid, count integer) returns void language plpgsql as $$
begin
  for i in 1..count loop
    update public.messages set body = 'modifié ' || i
    where id = (select id from public.messages where conversation_id = conversation order by created_at, id limit 1);
  end loop;
end;
$$;
grant execute on function pg_temp.edit(uuid, integer) to authenticated;

-- A minute passes.
create function pg_temp.a_minute_later() returns void language sql security definer as $$
  update private.message_writes set written_at = written_at - interval '61 seconds';
$$;
grant execute on function pg_temp.a_minute_later() to authenticated;

create function pg_temp.conversation() returns uuid language sql security definer as $$
  select id from public.conversations where owner_id = '22222222-2222-2222-2222-222222222222';
$$;
grant execute on function pg_temp.conversation() to authenticated;

set local role authenticated;
select pg_temp.act_as('camille');

-- Write 1: the conversation's first message.
select public.create_conversation('Limite', 'Premier message');

select lives_ok($$select pg_temp.send(pg_temp.conversation(), 24)$$, '25 messages in a minute pass');
select lives_ok($$select pg_temp.edit(pg_temp.conversation(), 5)$$, 'and 5 edits: 30 writes');
select throws_ok(
  $$select pg_temp.send(pg_temp.conversation(), 1)$$, 'VX429', null, 'the 31st write is refused'
);
select throws_ok(
  $$select pg_temp.edit(pg_temp.conversation(), 1)$$, 'VX429', null, 'an edit too: they count together'
);
select throws_ok(
  $$select public.create_conversation('Autre', 'Bonjour')$$, 'VX429', null, 'and a new conversation'
);

-- Another participant has his own limit.
select pg_temp.act_as('leo');
select lives_ok($$select pg_temp.send(pg_temp.conversation(), 1)$$, 'the responder still writes');

-- A minute later, Camille writes again.
select pg_temp.act_as('camille');
select pg_temp.a_minute_later();
select lives_ok($$select pg_temp.send(pg_temp.conversation(), 1)$$, 'a minute later, writing works again');

-- The log never grows past the last minute.
set local role postgres;
select is(
  (select count(*) from private.message_writes where written_at < now() - interval '1 minute'
     and participant_id = '22222222-2222-2222-2222-222222222222'),
  0::bigint,
  'older writes are forgotten'
);

select * from finish();
rollback;
