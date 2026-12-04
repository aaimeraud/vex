-- Organizing conversations: both participants rename; only the user
-- archives, unarchives and deletes her own. A new message unarchives; a
-- delete takes everything with it.
-- Camille is the user, Léo the responder, Sacha another account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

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
create function pg_temp.conversation(field text) returns text language sql security definer as $$
  select case field
    when 'title' then title
    when 'archived' then (archived_at is not null)::text
  end
  from public.conversations where id = current_setting('test.conversation_id')::uuid;
$$;
create function pg_temp.rows_left() returns text language sql security definer as $$
  select format('conversations %s, messages %s, versions %s, reads %s, hidden %s',
    (select count(*) from public.conversations where id = current_setting('test.doomed_id')::uuid),
    (select count(*) from public.messages where conversation_id = current_setting('test.doomed_id')::uuid),
    (select count(*) from public.message_versions where message_id = current_setting('test.doomed_message')::uuid),
    (select count(*) from public.conversation_reads where conversation_id = current_setting('test.doomed_id')::uuid),
    (select count(*) from public.hidden_conversations where conversation_id = current_setting('test.doomed_id')::uuid));
$$;
grant execute on function pg_temp.conversation(text), pg_temp.rows_left() to authenticated;

set local role authenticated;

-- Camille asks, Léo answers.
select pg_temp.act_as('camille');
select set_config('test.conversation_id',
  public.create_conversation('Un vélo', 'Quel budget ?')::text, true);
select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Autour de 500 €.');

-- ---------------------------------------------------------------- Rename
select pg_temp.act_as('camille');
select lives_ok(
  $$update public.conversations set title = 'Vélo de ville'
    where id = current_setting('test.conversation_id')::uuid$$,
  'the user renames her conversation'
);
select pg_temp.act_as('leo');
select lives_ok(
  $$update public.conversations set title = 'Budget vélo'
    where id = current_setting('test.conversation_id')::uuid$$,
  'the responder renames it too'
);
select is(pg_temp.conversation('title'), 'Budget vélo', 'the new title is stored');
select throws_ok(
  $$update public.conversations set title = '   '
    where id = current_setting('test.conversation_id')::uuid$$,
  '23514', null, 'a title stays between 1 and 100 characters'
);
select pg_temp.act_as('sacha');
update public.conversations set title = 'Piraté'
  where id = current_setting('test.conversation_id')::uuid;
select is(pg_temp.conversation('title'), 'Budget vélo', 'another account renames nothing');

-- ---------------------------------------------------------------- Archive
select pg_temp.act_as('camille');
select lives_ok(
  $$update public.conversations set archived_at = now()
    where id = current_setting('test.conversation_id')::uuid$$,
  'the user archives her conversation'
);
select is(pg_temp.conversation('archived'), 'true', 'it is archived');
select lives_ok(
  $$update public.conversations set archived_at = null
    where id = current_setting('test.conversation_id')::uuid$$,
  'the user unarchives it'
);
select is(pg_temp.conversation('archived'), 'false', 'it is back in her list');

select pg_temp.act_as('leo');
select throws_ok(
  $$update public.conversations set archived_at = now()
    where id = current_setting('test.conversation_id')::uuid$$,
  '42501', null, 'the responder cannot archive'
);
select pg_temp.act_as('sacha');
update public.conversations set archived_at = now()
  where id = current_setting('test.conversation_id')::uuid;
select is(pg_temp.conversation('archived'), 'false', 'another account archives nothing');

select pg_temp.act_as('camille');
select throws_ok(
  $$update public.conversations set last_message_at = now()
    where id = current_setting('test.conversation_id')::uuid$$,
  '42501', null, 'the user changes the title and the archive only'
);

-- ---------------------------------------------------------------- Unarchive
update public.conversations set archived_at = now()
  where id = current_setting('test.conversation_id')::uuid;
insert into public.messages (conversation_id, body)
  values (current_setting('test.conversation_id')::uuid, 'Et un casque ?');
select is(pg_temp.conversation('archived'), 'false', 'her new message unarchives');

update public.conversations set archived_at = now()
  where id = current_setting('test.conversation_id')::uuid;
select pg_temp.act_as('leo');
select lives_ok(
  $$insert into public.messages (conversation_id, body)
    values (current_setting('test.conversation_id')::uuid, 'Tu as trouvé ?')$$,
  'the responder follows up on an archived conversation'
);
select is(pg_temp.conversation('archived'), 'false', 'his follow-up unarchives too');

select pg_temp.act_as('camille');
update public.conversations set archived_at = now()
  where id = current_setting('test.conversation_id')::uuid;
update public.messages set body = 'Et un casque, aussi ?'
  where conversation_id = current_setting('test.conversation_id')::uuid
    and author_id = '22222222-2222-2222-2222-222222222222'
    and body = 'Et un casque ?';
select is(pg_temp.conversation('archived'), 'true', 'an edit is not a new message: still archived');

-- ---------------------------------------------------------------- Delete
-- A conversation with everything that hangs from it: messages, a version,
-- reads and the responder's hiding.
select set_config('test.doomed_id',
  public.create_conversation('Un entretien', 'Comment me préparer ?')::text, true);
select set_config('test.doomed_message',
  (select id::text from public.messages where conversation_id = current_setting('test.doomed_id')::uuid), true);
update public.messages set body = 'Comment me préparer à un entretien ?'
  where id = current_setting('test.doomed_message')::uuid;
select public.mark_conversation_read(current_setting('test.doomed_id')::uuid);
select pg_temp.act_as('leo');
insert into public.messages (conversation_id, body)
  values (current_setting('test.doomed_id')::uuid, 'Relis l''offre.');
select public.mark_conversation_read(current_setting('test.doomed_id')::uuid);
insert into public.hidden_conversations (conversation_id)
  values (current_setting('test.doomed_id')::uuid);
select is(pg_temp.rows_left(), 'conversations 1, messages 2, versions 1, reads 2, hidden 1',
  'the conversation has messages, a version, reads and a hiding');

delete from public.conversations where id = current_setting('test.doomed_id')::uuid;
select is(pg_temp.rows_left(), 'conversations 1, messages 2, versions 1, reads 2, hidden 1',
  'the responder cannot delete it');

select pg_temp.act_as('sacha');
delete from public.conversations where id = current_setting('test.doomed_id')::uuid;
select is(pg_temp.rows_left(), 'conversations 1, messages 2, versions 1, reads 2, hidden 1',
  'another account cannot either');

select pg_temp.act_as('camille');
select lives_ok(
  $$delete from public.conversations where id = current_setting('test.doomed_id')::uuid$$,
  'the user deletes her conversation'
);
select is(pg_temp.rows_left(), 'conversations 0, messages 0, versions 0, reads 0, hidden 0',
  'everything goes with it, with no trash');

-- ---------------------------------------------------------------- Anonymous
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok(
  $$update public.conversations set title = 'Anonyme'$$,
  '42501', null, 'a visitor without a session renames nothing'
);
select throws_ok(
  $$delete from public.conversations$$,
  '42501', null, 'a visitor without a session deletes nothing'
);
reset role;
select is(pg_temp.conversation('title'), 'Budget vélo', 'the title is untouched');

select * from finish();
rollback;
