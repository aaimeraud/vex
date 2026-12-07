-- Avatars: a public Storage bucket where each participant writes only in
-- their own folder (<user_id>/), and the display name rule (1 to 40
-- characters, spaces alone do not count). Camille is the user, Léo the
-- responder.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- The Storage API turns this on before it deletes; without it a guard
-- trigger refuses every SQL delete with the same 42501 as the RLS.
set local storage.allow_delete_query = 'true';

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test', '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test', '{}', 'authenticated', 'authenticated');
insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Léo'),
  ('22222222-2222-2222-2222-222222222222', 'Camille');

-- ---------------------------------------------------------------- The bucket
select ok(
  (select public from storage.buckets where id = 'avatars'),
  'the avatars bucket is public: an <img> reads it without a token'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'avatars'),
  array['image/webp', 'image/png'],
  'it only takes the images the browser produces'
);

-- ---------------------------------------------------------------- Camille
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('avatars', '22222222-2222-2222-2222-222222222222/avatar.webp', '22222222-2222-2222-2222-222222222222')$$,
  'a participant writes in her own folder'
);
select lives_ok(
  $$update storage.objects set metadata = '{"size": 1}'
    where bucket_id = 'avatars' and name = '22222222-2222-2222-2222-222222222222/avatar.webp'$$,
  'and replaces her photo'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('avatars', '11111111-1111-1111-1111-111111111111/avatar.webp', '22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'never in the folder of the other'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('avatars', 'avatar.webp', '22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'nor at the root of the bucket'
);

-- Léo's photo, put there by the service role.
reset role;
insert into storage.objects (bucket_id, name, owner_id)
values ('avatars', '11111111-1111-1111-1111-111111111111/avatar.webp', '11111111-1111-1111-1111-111111111111');
set local role authenticated;

update storage.objects set metadata = '{"size": 2}'
  where bucket_id = 'avatars' and name = '11111111-1111-1111-1111-111111111111/avatar.webp';
delete from storage.objects
  where bucket_id = 'avatars' and name = '11111111-1111-1111-1111-111111111111/avatar.webp';
reset role;
-- A deleted row would read null too: 'untouched' only if it is still there.
select is(
  (select coalesce(metadata::text, 'untouched') from storage.objects
    where bucket_id = 'avatars' and name = '11111111-1111-1111-1111-111111111111/avatar.webp'),
  'untouched',
  'she can neither replace nor delete the photo of the other'
);
set local role authenticated;

select lives_ok(
  $$delete from storage.objects
    where bucket_id = 'avatars' and name = '22222222-2222-2222-2222-222222222222/avatar.webp'$$,
  'she removes her own photo'
);
select is(
  (select count(*) from storage.objects where bucket_id = 'avatars'
    and name = '22222222-2222-2222-2222-222222222222/avatar.webp')::int,
  0,
  'and it is gone'
);

-- ---------------------------------------------------------------- Display name
select throws_ok(
  $$update public.profiles set display_name = ''
    where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'a display name is never empty'
);
select throws_ok(
  $$update public.profiles set display_name = '   '
    where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'nor only spaces'
);
select throws_ok(
  format($$update public.profiles set display_name = %L
    where id = '22222222-2222-2222-2222-222222222222'$$, repeat('é', 41)),
  '23514', null, 'nor longer than 40 characters'
);
select lives_ok(
  format($$update public.profiles set display_name = %L
    where id = '22222222-2222-2222-2222-222222222222'$$, repeat('é', 40)),
  '40 characters fit, accents included'
);

-- ---------------------------------------------------------------- Anonymous
reset role;
set local role anon;
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('avatars', '22222222-2222-2222-2222-222222222222/avatar.webp')$$,
  '42501', null, 'a visitor without a session writes nothing'
);

select * from finish();
rollback;
