-- conversations and messages: RLS, create_conversation, constraints, the
-- last-message trigger, "never empty" and the cascade.
-- Camille is the user, Léo the responder, Sacha another account that must
-- never see Camille's conversations.
begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test',
   '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test',
   '{}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'sacha@vex.test',
   '{}', 'authenticated', 'authenticated');

-- Claims as Supabase Auth puts them in the JWT.
create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', case who
    when 'leo' then '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "app_metadata": {"role": "responder"}}'
    when 'camille' then '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}}'
    when 'sacha' then '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated", "app_metadata": {}}'
  end, true);
$$;
grant execute on function pg_temp.act_as(text) to authenticated;

-- ---------------------------------------------------------------- Camille
set local role authenticated;
select pg_temp.act_as('camille');

select lives_ok(
  $$select set_config('test.conversation_id',
      public.create_conversation('Lire un fichier', 'Comment lire un fichier ?')::text, true)$$,
  'the user creates a conversation with its first message'
);

select results_eq(
  $$select title, owner_id::text from public.conversations
    where id = current_setting('test.conversation_id')::uuid$$,
  $$values ('Lire un fichier', '22222222-2222-2222-2222-222222222222')$$,
  'the conversation belongs to the user'
);

select results_eq(
  $$select body, author_id::text from public.messages
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  $$values ('Comment lire un fichier ?', '22222222-2222-2222-2222-222222222222')$$,
  'the first message is saved, written by the user'
);

select results_eq(
  $$select c.last_message_author_id::text, c.last_message_at = m.created_at
    from public.conversations c join public.messages m on m.conversation_id = c.id
    where c.id = current_setting('test.conversation_id')::uuid$$,
  $$values ('22222222-2222-2222-2222-222222222222', true)$$,
  'the trigger records the first message as the last one'
);

select lives_ok(
  $$insert into public.messages (conversation_id, body)
    values (current_setting('test.conversation_id')::uuid, 'Et en Rust ?')$$,
  'the user writes another message in her conversation'
);

select throws_ok(
  $$insert into public.messages (conversation_id, body, author_id)
    values (current_setting('test.conversation_id')::uuid, 'Usurpé',
            '11111111-1111-1111-1111-111111111111')$$,
  '42501', null,
  'the user cannot write a message in someone else''s name'
);

select throws_ok(
  $$select public.create_conversation('', 'Bonjour')$$,
  '23514', null,
  'an empty title is refused'
);

select throws_ok(
  $$select public.create_conversation(repeat('a', 101), 'Bonjour')$$,
  '23514', null,
  'a title over 100 characters is refused'
);

select throws_ok(
  $$select public.create_conversation(' Nouvelle  conversation ', 'Bonjour')$$,
  '23514', null,
  'the screen label is never stored as a title'
);

select throws_ok(
  $$select public.create_conversation('Titre', '  ' || chr(10) || '  ')$$,
  '23514', null,
  'a message made of spaces is refused'
);

select throws_ok(
  $$select public.create_conversation('Titre', repeat('a', 10001))$$,
  '23514', null,
  'a message over 10 000 characters is refused'
);

select lives_ok(
  $$select public.create_conversation('Titre', repeat('a', 10000))$$,
  'a message of exactly 10 000 characters is accepted'
);

-- A conversation without a message is refused when the transaction commits.
-- `set constraints … immediate` runs that check now, inside the test.
select throws_ok(
  $$with c as (insert into public.conversations (title) values ('Vide') returning id)
    select 1 from c;
    set constraints all immediate$$,
  '23514', null,
  'a conversation can never be empty'
);
set constraints all deferred;

-- ---------------------------------------------------------------- Sacha
select pg_temp.act_as('sacha');

select is_empty(
  $$select 1 from public.conversations
    where id = current_setting('test.conversation_id')::uuid$$,
  'another account does not see the user''s conversation'
);

select is_empty(
  $$select 1 from public.messages
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  'another account does not see the user''s messages'
);

select throws_ok(
  $$insert into public.messages (conversation_id, body)
    values (current_setting('test.conversation_id')::uuid, 'Intrusion')$$,
  '42501', null,
  'another account cannot write in the user''s conversation'
);

-- ---------------------------------------------------------------- Léo
select pg_temp.act_as('leo');

select isnt_empty(
  $$select 1 from public.conversations
    where id = current_setting('test.conversation_id')::uuid$$,
  'the responder sees the user''s conversation'
);

select is(
  (select count(*)::int from public.messages
   where conversation_id = current_setting('test.conversation_id')::uuid),
  2,
  'the responder sees the user''s messages'
);

select lives_ok(
  $$insert into public.messages (conversation_id, body)
    values (current_setting('test.conversation_id')::uuid, 'Avec std::fs.')$$,
  'the responder replies in the user''s conversation'
);

select is(
  (select last_message_author_id::text from public.conversations
   where id = current_setting('test.conversation_id')::uuid),
  '11111111-1111-1111-1111-111111111111',
  'the trigger records the reply as the last message'
);

select throws_ok(
  $$select public.create_conversation('Titre', 'Bonjour')$$,
  '42501', null,
  'the responder cannot open a conversation'
);

-- Deleting is the user's (GDEV-104): RLS filters the row out for him.
delete from public.conversations
  where id = current_setting('test.conversation_id')::uuid;
select is(
  (select count(*)::int from public.conversations
   where id = current_setting('test.conversation_id')::uuid),
  1,
  'the responder cannot delete a conversation'
);

select throws_ok(
  $$delete from public.messages
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  '42501', null,
  'the responder cannot delete messages'
);

-- He renames since GDEV-104 (organize.test.sql), but never archives.
select throws_ok(
  $$update public.conversations set archived_at = now()
    where id = current_setting('test.conversation_id')::uuid$$,
  '42501', null,
  'the responder cannot archive a conversation'
);

-- Each participant edits only their own messages (GDEV-102): RLS filters
-- out the user's, so the update runs and changes nothing.
update public.messages set body = 'Réécrit'
  where conversation_id = current_setting('test.conversation_id')::uuid
    and author_id <> '11111111-1111-1111-1111-111111111111';
select is(
  (select count(*)::int from public.messages
   where conversation_id = current_setting('test.conversation_id')::uuid and body = 'Réécrit'),
  0,
  'the responder cannot edit the user''s messages'
);

select throws_ok(
  $$update public.conversations set last_message_author_id = null
    where id = current_setting('test.conversation_id')::uuid$$,
  '42501', null,
  'nobody updates the last-message columns by hand'
);

-- ---------------------------------------------------------------- Camille again
select pg_temp.act_as('camille');

select is(
  (select count(*)::int from public.messages
   where conversation_id = current_setting('test.conversation_id')::uuid),
  3,
  'the user sees the responder''s reply'
);

select throws_ok(
  $$delete from public.messages
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  '42501', null,
  'messages cannot be deleted (out of scope for v1)'
);

-- ---------------------------------------------------------------- Anonymous
reset role;
set local role anon;

select throws_ok('select * from public.conversations', '42501', null,
  'an anonymous visitor cannot read conversations');
select throws_ok('select * from public.messages', '42501', null,
  'an anonymous visitor cannot read messages');

-- ---------------------------------------------------------------- Cascade
reset role;
delete from public.conversations where id = current_setting('test.conversation_id')::uuid;

select is_empty(
  $$select 1 from public.messages
    where conversation_id = current_setting('test.conversation_id')::uuid$$,
  'deleting a conversation deletes its messages'
);

select * from finish();
rollback;
