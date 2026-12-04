-- RLS of public.profiles: both participants read every profile, each one
-- updates only their own row, and an anonymous visitor sees nothing.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- Two participants, created as the admin script would.
insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test',
   '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test',
   '{}', 'authenticated', 'authenticated');

insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Léo'),
  ('22222222-2222-2222-2222-222222222222', 'Camille');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'RLS is enabled on profiles'
);

-- As the user (Camille).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);

-- Only this test's rows: the local accounts of `pnpm admin create-local`
-- may exist too.
select results_eq(
  $$select display_name from public.profiles
    where id in ('11111111-1111-1111-1111-111111111111',
                 '22222222-2222-2222-2222-222222222222')
    order by display_name$$,
  $$values ('Camille'), ('Léo')$$,
  'the user reads both profiles'
);

update public.profiles set display_name = 'Cam'
where id = '22222222-2222-2222-2222-222222222222';
select is(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Cam',
  'the user updates her own display name'
);

update public.profiles set display_name = 'Pirate'
where id = '11111111-1111-1111-1111-111111111111';
select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Léo',
  'the user cannot update the responder''s profile'
);

select throws_ok(
  $$insert into public.profiles (id, display_name)
    values ('33333333-3333-3333-3333-333333333333', 'Intrus')$$,
  '42501',
  null,
  'a participant cannot create a profile'
);

select throws_ok(
  $$update public.profiles set id = '33333333-3333-3333-3333-333333333333'
    where id = '22222222-2222-2222-2222-222222222222'$$,
  '42501',
  null,
  'a participant cannot change the id of a profile'
);

select throws_ok(
  $$update public.profiles set display_name = '   '
    where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514',
  null,
  'a blank display name is refused'
);

-- As the responder (Léo).
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

update public.profiles set display_name = 'Camille'
where id = '22222222-2222-2222-2222-222222222222';
select is(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Cam',
  'the responder cannot update the user''s profile'
);

-- As an anonymous visitor.
reset role;
set local role anon;
select throws_ok(
  'select * from public.profiles',
  '42501',
  null,
  'an anonymous visitor cannot read profiles'
);

select * from finish();
rollback;
