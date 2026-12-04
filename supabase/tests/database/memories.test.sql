-- memories: the responder's private note about a user. Only he reads and
-- writes it; the user never sees it, even counted; 50 000 characters at most.
-- Camille is the user, Léo the responder, Sacha another account.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test', '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test', '{}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'sacha@vex.test', '{}', 'authenticated', 'authenticated');
insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Léo'),
  ('22222222-2222-2222-2222-222222222222', 'Camille'),
  ('33333333-3333-3333-3333-333333333333', 'Sacha');

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', case who
    when 'leo' then '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated", "app_metadata": {"role": "responder"}}'
    when 'camille' then '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated", "app_metadata": {}}'
    when 'sacha' then '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated", "app_metadata": {}}'
  end, true);
$$;
grant execute on function pg_temp.act_as(text) to authenticated;

-- What the table holds, whatever the caller may read.
create function pg_temp.memory() returns text language sql security definer as $$
  select content from public.memories where user_id = '22222222-2222-2222-2222-222222222222';
$$;
grant execute on function pg_temp.memory() to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------- Responder
select pg_temp.act_as('leo');
select lives_ok(
  $$insert into public.memories (user_id, content)
    values ('22222222-2222-2222-2222-222222222222', 'Aime le vélo.')
    on conflict (user_id) do update set user_id = excluded.user_id, content = excluded.content$$,
  'the responder creates the note with an upsert'
);
select lives_ok(
  $$insert into public.memories (user_id, content)
    values ('22222222-2222-2222-2222-222222222222', 'Aime le vélo et la montagne.')
    on conflict (user_id) do update set user_id = excluded.user_id, content = excluded.content$$,
  'the same upsert updates it'
);
select is(pg_temp.memory(), 'Aime le vélo et la montagne.', 'one note per user, with the latest content');
select is(
  (select content from public.memories where user_id = '22222222-2222-2222-2222-222222222222'),
  'Aime le vélo et la montagne.',
  'the responder reads it'
);
select throws_ok(
  format($$update public.memories set content = %L
    where user_id = '22222222-2222-2222-2222-222222222222'$$, repeat('a', 50001)),
  '23514', null, 'a note holds 50 000 characters at most'
);
select lives_ok(
  format($$update public.memories set content = %L
    where user_id = '22222222-2222-2222-2222-222222222222'$$, repeat('é', 50000)),
  '50 000 characters fit, accents included'
);
select throws_ok(
  $$update public.memories set updated_at = '2000-01-01'
    where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'updated_at is the trigger''s, never the responder''s'
);
select has_trigger('public', 'memories', 'memories_set_updated_at', 'every update moves updated_at');
select throws_ok(
  $$delete from public.memories where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'nobody deletes a note: emptying it is enough'
);

-- ---------------------------------------------------------------- The user
select pg_temp.act_as('camille');
select is((select count(*) from public.memories)::int, 0, 'the user cannot see, nor count, the note');
select throws_ok(
  $$insert into public.memories (user_id, content)
    values ('22222222-2222-2222-2222-222222222222', 'Je lis ta note.')$$,
  '42501', null, 'the user cannot write a note'
);
update public.memories set content = 'Effacé.';
select is(left(pg_temp.memory(), 3), 'ééé', 'nor change it');

select pg_temp.act_as('sacha');
select is((select count(*) from public.memories)::int, 0, 'another account sees nothing either');
select throws_ok(
  $$insert into public.memories (user_id, content)
    values ('33333333-3333-3333-3333-333333333333', 'Ma propre note.')$$,
  '42501', null, 'nor writes a note, even about itself'
);

-- ---------------------------------------------------------------- Anonymous
reset role;
set local role anon;
select throws_ok(
  $$select * from public.memories$$,
  '42501', null, 'a visitor without a session reads nothing'
);
select throws_ok(
  $$insert into public.memories (user_id, content)
    values ('22222222-2222-2222-2222-222222222222', 'x')$$,
  '42501', null, 'nor writes anything'
);

select * from finish();
rollback;
