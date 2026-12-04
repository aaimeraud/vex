-- Editing a message: only its author, only its body. Each edit keeps the
-- previous body in message_versions, which only the trigger writes. An edit
-- leaves the conversation's order and turn as they were.
-- Camille is the user, Léo the responder, Sacha another account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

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

-- What the database holds, whatever the caller may read.
create function pg_temp.body(message uuid) returns text language sql security definer as $$
  select body from public.messages where id = message;
$$;
create function pg_temp.version_count(message uuid) returns int language sql security definer as $$
  select count(*)::int from public.message_versions where message_id = message;
$$;
grant execute on function pg_temp.body(uuid), pg_temp.version_count(uuid) to authenticated;

set local role authenticated;

-- Camille asks, Léo answers.
select pg_temp.act_as('camille');
select set_config('test.conversation_id',
  public.create_conversation('Un vélo', 'Quel budget ?')::text, true);
select set_config('test.camille_message',
  (select id::text from public.messages
   where conversation_id = current_setting('test.conversation_id')::uuid), true);
select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Autour de 500 €.');
select set_config('test.leo_message',
  (select id::text from public.messages
   where conversation_id = current_setting('test.conversation_id')::uuid
     and author_id = '11111111-1111-1111-1111-111111111111'), true);

-- The conversation as the edits must leave it.
reset role;
create function pg_temp.last_message() returns text language sql security definer as $$
  select last_message_at::text || '|' || last_message_author_id::text
  from public.conversations where id = current_setting('test.conversation_id')::uuid;
$$;
grant execute on function pg_temp.last_message() to authenticated;
select set_config('test.last_message', pg_temp.last_message(), true);
set local role authenticated;

-- ---------------------------------------------------------------- The author
select pg_temp.act_as('camille');
select lives_ok(
  $$update public.messages set body = 'Quel budget pour un vélo de ville ?'
    where id = current_setting('test.camille_message')::uuid$$,
  'the user edits her message'
);
select is(pg_temp.body(current_setting('test.camille_message')::uuid),
  'Quel budget pour un vélo de ville ?', 'the new body is stored');
select is(pg_temp.version_count(current_setting('test.camille_message')::uuid), 1,
  'the edit keeps one earlier version');
select is(
  (select body from public.message_versions
   where message_id = current_setting('test.camille_message')::uuid),
  'Quel budget ?', 'the version holds the previous body, and she reads it');
select isnt(
  (select edited_at from public.messages where id = current_setting('test.camille_message')::uuid),
  null, 'the message is marked edited');
select is(pg_temp.last_message(), current_setting('test.last_message'),
  'an edit changes neither the order nor whose turn it is');

select lives_ok(
  $$update public.messages set body = 'Quel budget pour un vélo de ville ?'
    where id = current_setting('test.camille_message')::uuid$$,
  'saving the same text is allowed'
);
select is(pg_temp.version_count(current_setting('test.camille_message')::uuid), 1,
  'but keeps no version: nothing changed');

select pg_temp.act_as('leo');
update public.messages set body = 'Autour de 600 €.'
  where id = current_setting('test.leo_message')::uuid;
update public.messages set body = 'Entre 500 et 600 €.'
  where id = current_setting('test.leo_message')::uuid;
select is(pg_temp.version_count(current_setting('test.leo_message')::uuid), 2,
  'the responder edits his message, as often as he likes');
select is(pg_temp.last_message(), current_setting('test.last_message'),
  'his edits leave the conversation as it was too');

-- ---------------------------------------------------------------- Not the author
-- RLS filters the row out: the update runs and changes nothing.
update public.messages set body = 'Rien.'
  where id = current_setting('test.camille_message')::uuid;
select is(pg_temp.body(current_setting('test.camille_message')::uuid),
  'Quel budget pour un vélo de ville ?', 'the responder cannot edit the user''s message');

select pg_temp.act_as('sacha');
update public.messages set body = 'Rien.'
  where id = current_setting('test.leo_message')::uuid;
select is(pg_temp.body(current_setting('test.leo_message')::uuid),
  'Entre 500 et 600 €.', 'another account cannot edit it either');
select is(
  (select count(*)::int from public.message_versions
   where message_id = current_setting('test.leo_message')::uuid),
  0, 'nor read its versions');

-- ---------------------------------------------------------------- The body only
select pg_temp.act_as('camille');
select throws_ok(
  $$update public.messages set author_id = '33333333-3333-3333-3333-333333333333'
    where id = current_setting('test.camille_message')::uuid$$,
  '42501', null, 'the author cannot change anything but the body'
);

-- ---------------------------------------------------------------- Versions
select throws_ok(
  $$insert into public.message_versions (message_id, body)
    values (current_setting('test.camille_message')::uuid, 'Faux.')$$,
  '42501', null, 'nobody writes a version directly'
);
select throws_ok(
  $$update public.message_versions set body = 'Faux.'$$,
  '42501', null, 'nobody rewrites a version'
);
select throws_ok(
  $$delete from public.message_versions$$,
  '42501', null, 'nobody deletes a version either'
);
select throws_ok(
  $$update public.messages set edited_at = null
    where id = current_setting('test.camille_message')::uuid$$,
  '42501', null, 'nobody sets edited_at by hand'
);

-- ---------------------------------------------------------------- Hidden
-- Léo hid the answered conversation: Camille editing her message is not a
-- new message, so it stays hidden (only an insert unhides).
select pg_temp.act_as('leo');
insert into public.hidden_conversations (conversation_id)
  values (current_setting('test.conversation_id')::uuid);
select pg_temp.act_as('camille');
update public.messages set body = 'Quel budget, casque compris ?'
  where id = current_setting('test.camille_message')::uuid;
select pg_temp.act_as('leo');
select is(
  (select count(*)::int from public.hidden_conversations
   where conversation_id = current_setting('test.conversation_id')::uuid),
  1, 'her edit leaves the conversation hidden'
);

-- ---------------------------------------------------------------- Cascade
reset role;
delete from public.conversations where id = current_setting('test.conversation_id')::uuid;
select is(pg_temp.version_count(current_setting('test.leo_message')::uuid), 0,
  'versions go with their message');

select * from finish();
rollback;
