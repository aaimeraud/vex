-- Private Broadcast channels "typing:<conversation id>": who may join one
-- (select on realtime.messages) and send on it (insert).
-- Realtime checks a join the same way: it sets realtime.topic and the JWT
-- claims, then reads realtime.messages under RLS.
-- Camille is the user, Léo the responder, Sacha another account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test', '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test', '{}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'sacha@vex.test', '{}', 'authenticated', 'authenticated');

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', case who
    when 'leo' then '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "app_metadata": {"role": "responder"}}'
    when 'camille' then '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}}'
    when 'sacha' then '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated", "app_metadata": {}}'
  end, true);
$$;
grant execute on function pg_temp.act_as(text) to authenticated, anon;

-- What a join reads: the rows of the topic set for this transaction.
create function pg_temp.can_join(topic text) returns boolean language sql as $$
  select set_config('realtime.topic', topic, true) is not null
    and exists (select 1 from realtime.messages m where m.topic = realtime.topic());
$$;
grant execute on function pg_temp.can_join(text) to authenticated, anon;

-- Camille's conversation, and one row per topic for the joins to find.
set local role authenticated;
select pg_temp.act_as('camille');
select set_config('test.topic',
  'typing:' || public.create_conversation('Un entretien', 'Comment me préparer ?')::text, true);
reset role;
insert into realtime.messages (topic, extension, event, payload, private)
values
  (current_setting('test.topic'), 'broadcast', 'typing', '{}', true),
  (current_setting('test.topic'), 'presence', 'typing', '{}', true),
  ('typing:not-a-uuid', 'broadcast', 'typing', '{}', true),
  ('typing:00000000-0000-0000-0000-000000000000', 'broadcast', 'typing', '{}', true);

-- ---------------------------------------------------------------- Join
set local role authenticated;
select pg_temp.act_as('camille');
select ok(pg_temp.can_join(current_setting('test.topic')), 'the user joins her conversation''s channel');
select ok(not pg_temp.can_join('typing:not-a-uuid'), 'a malformed topic is refused, without an error');
select ok(not pg_temp.can_join('typing:00000000-0000-0000-0000-000000000000'),
  'a conversation that does not exist is refused');
-- The topic holds a Presence row too: only the Broadcast one is readable.
select set_config('realtime.topic', current_setting('test.topic'), true);
select is(
  (select count(*)::int from realtime.messages m
   where m.topic = current_setting('test.topic') and m.extension = 'presence'),
  0,
  'only Broadcast is readable, not Presence'
);

select pg_temp.act_as('leo');
select ok(pg_temp.can_join(current_setting('test.topic')), 'the responder joins it too');

select pg_temp.act_as('sacha');
select ok(not pg_temp.can_join(current_setting('test.topic')), 'another account cannot join it');

-- ---------------------------------------------------------------- Send
select pg_temp.act_as('camille');
select set_config('realtime.topic', current_setting('test.topic'), true);
select lives_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values (realtime.topic(), 'broadcast', 'typing', '{}', true)$$,
  'the user sends on her conversation''s channel'
);
select throws_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values (realtime.topic(), 'presence', 'typing', '{}', true)$$,
  '42501', null, 'only Broadcast is allowed, not Presence'
);

select pg_temp.act_as('leo');
select lives_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values (realtime.topic(), 'broadcast', 'typing', '{}', true)$$,
  'the responder sends on it too'
);

select pg_temp.act_as('sacha');
select throws_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values (realtime.topic(), 'broadcast', 'typing', '{}', true)$$,
  '42501', null, 'another account cannot send on it'
);

-- ---------------------------------------------------------------- Anonymous
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select ok(not pg_temp.can_join(current_setting('test.topic')), 'a visitor without a session cannot join');
select set_config('realtime.topic', current_setting('test.topic'), true);
select throws_ok(
  $$insert into realtime.messages (topic, extension, event, payload, private)
    values (realtime.topic(), 'broadcast', 'typing', '{}', true)$$,
  '42501', null, 'a visitor without a session cannot send'
);

select * from finish();
rollback;
