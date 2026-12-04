-- conversation_reads: who reads what, the computed "unread", the count of
-- conversations to answer, and the cascade.
-- Camille is the user, Léo the responder, Sacha another account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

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

-- created_at is now(), the start of this one test transaction: every
-- message here is older than any read (clock_timestamp()), unless a test
-- dates it later on purpose.
create function pg_temp.unread_for(who text) returns boolean language plpgsql as $$
declare result boolean;
begin
  perform pg_temp.act_as(who);
  select c.unread into result from public.conversations c
    where c.id = current_setting('test.conversation_id')::uuid;
  return result;
end;
$$;
grant execute on function pg_temp.unread_for(text) to authenticated;

create function pg_temp.leo_read() returns timestamptz language sql as $$
  select last_read_at from public.conversation_reads
  where conversation_id = current_setting('test.conversation_id')::uuid
    and participant_id = '11111111-1111-1111-1111-111111111111';
$$;
grant execute on function pg_temp.leo_read() to authenticated;

set local role authenticated;

-- The local database may hold conversations already: counts are compared to
-- what the responder saw before the test.
select pg_temp.act_as('leo');
select set_config('test.to_answer_before', public.count_to_answer()::text, true);

-- ---------------------------------------------------------------- Unread
select pg_temp.act_as('camille');
select set_config('test.conversation_id',
  public.create_conversation('Lire un fichier', 'Comment lire un fichier ?')::text, true);

select is(pg_temp.unread_for('camille'), false,
  'her own message does not make the conversation unread for the user');
select is(pg_temp.unread_for('leo'), true,
  'without a read row, the responder sees a new message as unread');

select pg_temp.act_as('leo');
select lives_ok(
  $$select public.mark_conversation_read(current_setting('test.conversation_id')::uuid)$$,
  'the responder marks the conversation as read'
);
select is(pg_temp.unread_for('leo'), false, 'read up to the last message: not unread');

-- Nothing new from Camille: the read stays put, so no Realtime event.
select set_config('test.leo_read', pg_temp.leo_read()::text, true);
select public.mark_conversation_read(current_setting('test.conversation_id')::uuid);
select is(pg_temp.leo_read(), current_setting('test.leo_read')::timestamptz,
  'marking again with nothing new from the other keeps the read');

select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Avec std::fs.');
-- The reply is later than Camille's (nonexistent) read.
select is(pg_temp.unread_for('camille'), true, 'the reply is unread for the user');
select is(pg_temp.unread_for('leo'), false, 'his own reply does not make it unread for the responder');

select pg_temp.act_as('camille');
select public.mark_conversation_read(current_setting('test.conversation_id')::uuid);
select is(pg_temp.unread_for('camille'), false, 'marking again moves the read forward (upsert)');

insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Merci !');
-- In production each message has its own transaction: date this one after
-- the responder's read, as it would be.
reset role;
update public.messages set created_at = clock_timestamp() where body = 'Merci !';
set local role authenticated;
select pg_temp.act_as('leo');
select public.mark_conversation_read(current_setting('test.conversation_id')::uuid);
select cmp_ok(pg_temp.leo_read(), '>', current_setting('test.leo_read')::timestamptz,
  'a new message from the other moves the read forward');
-- Answered again, for the count below.
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Avec plaisir.');

-- ---------------------------------------------------------------- RLS
select pg_temp.act_as('camille');
select is(
  (select count(*)::int from public.conversation_reads
   where conversation_id = current_setting('test.conversation_id')::uuid),
  2,
  'the user reads both read rows of her conversation, hers and the responder''s'
);

select throws_ok(
  $$update public.conversation_reads set last_read_at = now() + interval '1 day'
    where participant_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null,
  'nobody sets a read time by hand'
);

select throws_ok(
  $$insert into public.conversation_reads (conversation_id, participant_id)
    values (current_setting('test.conversation_id')::uuid, '11111111-1111-1111-1111-111111111111')$$,
  '42501', null,
  'the user cannot write a read row in the responder''s name'
);

select pg_temp.act_as('sacha');
select is_empty(
  $$select 1 from public.conversation_reads
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  'another account sees no read row of the conversation'
);
select throws_ok(
  $$select public.mark_conversation_read(current_setting('test.conversation_id')::uuid)$$,
  '42501', null,
  'another account cannot mark the conversation as read'
);

-- ---------------------------------------------------------------- To answer
select pg_temp.act_as('camille');
select public.create_conversation('Deuxième', 'Une autre question');
select public.create_conversation('Troisième', 'Encore une');

select pg_temp.act_as('leo');
select is(public.count_to_answer() - current_setting('test.to_answer_before')::int, 2,
  'two conversations wait for the responder (the first one was answered)');

select pg_temp.act_as('sacha');
select is(public.count_to_answer(), 0, 'another account counts nothing of Camille''s');

-- ---------------------------------------------------------------- Anonymous
reset role;
set local role anon;
select throws_ok('select * from public.conversation_reads', '42501', null,
  'an anonymous visitor cannot read the read rows');

-- ---------------------------------------------------------------- Cascade and Realtime
reset role;
delete from public.conversations where id = current_setting('test.conversation_id')::uuid;
select is_empty(
  $$select 1 from public.conversation_reads
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  'deleting a conversation deletes its read rows'
);

select ok(
  exists (select 1 from pg_publication_tables
          where pubname = 'supabase_realtime' and tablename = 'conversation_reads'),
  'read rows are published to Realtime, for the live "Lu"'
);

select * from finish();
rollback;
