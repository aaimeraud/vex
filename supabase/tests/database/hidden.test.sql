-- hidden_conversations: the responder's own tidying of his inbox. The user
-- can never read, count or write it; her new message unhides; the row goes
-- with its conversation.
-- Camille is the user, Léo the responder, Sacha another account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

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
grant execute on function pg_temp.act_as(text) to authenticated;

create function pg_temp.hidden() returns boolean language sql security definer as $$
  select exists (
    select 1 from public.hidden_conversations
    where conversation_id = current_setting('test.conversation_id')::uuid
  );
$$;
grant execute on function pg_temp.hidden() to authenticated;

set local role authenticated;

-- Camille asks, Léo answers: an answered conversation.
select pg_temp.act_as('camille');
select set_config('test.conversation_id',
  public.create_conversation('Un vélo', 'Quel budget ?')::text, true);
select set_config('test.to_answer_id',
  public.create_conversation('Un entretien', 'Comment me préparer ?')::text, true);
select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Autour de 500 €.');

-- ---------------------------------------------------------------- Responder
select lives_ok(
  $$insert into public.hidden_conversations (conversation_id)
    values (current_setting('test.conversation_id')::uuid)$$,
  'the responder hides an answered conversation'
);
-- Counts stay on this test's conversation: the local database may hold more.
select is(
  (select count(*)::int from public.hidden_conversations
   where conversation_id = current_setting('test.conversation_id')::uuid), 1,
  'the responder reads his hidden conversations'
);
select throws_ok(
  $$insert into public.hidden_conversations (conversation_id)
    values (current_setting('test.to_answer_id')::uuid)$$,
  '42501', null, 'a conversation to answer cannot be hidden'
);

-- ---------------------------------------------------------------- User
select pg_temp.act_as('camille');
select is(
  (select count(*)::int from public.hidden_conversations), 0,
  'the user cannot read or count hidden conversations, not even hers'
);
select throws_ok(
  $$insert into public.hidden_conversations (conversation_id)
    values (current_setting('test.conversation_id')::uuid)$$,
  '42501', null, 'the user cannot hide'
);
delete from public.hidden_conversations;
select ok(pg_temp.hidden(), 'the user cannot unhide by deleting');
select throws_ok(
  $$update public.hidden_conversations set hidden_at = now()$$,
  '42501', null, 'nobody updates a hidden row: hide or unhide only'
);

select pg_temp.act_as('sacha');
select is(
  (select count(*)::int from public.hidden_conversations), 0,
  'another account sees nothing either'
);

-- ---------------------------------------------------------------- Unhide
select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Ou un peu plus.');
select ok(pg_temp.hidden(), 'the responder''s own message keeps it hidden');

select pg_temp.act_as('camille');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Merci, et pour un casque ?');
select ok(not pg_temp.hidden(), 'her new message unhides the conversation');

select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Une cinquantaine.');
select lives_ok(
  $$insert into public.hidden_conversations (conversation_id)
    values (current_setting('test.conversation_id')::uuid)$$,
  'answered again, it can be hidden again'
);
select lives_ok(
  $$delete from public.hidden_conversations
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  'the responder shows it again'
);
select ok(not pg_temp.hidden(), 'shown: no longer hidden');

-- ---------------------------------------------------------------- Cascade
insert into public.hidden_conversations (conversation_id)
  values (current_setting('test.conversation_id')::uuid);
reset role;
delete from public.conversations where id = current_setting('test.conversation_id')::uuid;
select ok(not pg_temp.hidden(), 'the hidden row goes with its conversation');

select * from finish();
rollback;
