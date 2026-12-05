-- push_subscriptions: only the responder keeps devices, and only his own.
-- The user can neither read nor write the table. Léo is the responder,
-- Camille a user, Sacha a second responder (to check "his own").
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'leo@vex.test', '{"role": "responder"}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test', '{"role": "user"}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'sacha@vex.test', '{"role": "responder"}', 'authenticated', 'authenticated');

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', case who when 'leo' then '11111111-1111-1111-1111-111111111111'
                    when 'camille' then '22222222-2222-2222-2222-222222222222'
                    else '33333333-3333-3333-3333-333333333333' end,
    'role', 'authenticated',
    'app_metadata', json_build_object('role', case who when 'camille' then 'user' else 'responder' end)
  )::text, true);
$$;
grant execute on function pg_temp.act_as(text) to authenticated;

-- The device was last seen a day ago.
create function pg_temp.age_devices() returns void language sql security definer as $$
  update public.push_subscriptions set last_seen_at = now() - interval '1 day';
$$;
grant execute on function pg_temp.age_devices() to authenticated;

create function pg_temp.last_seen() returns timestamptz language sql security definer as $$
  select last_seen_at from public.push_subscriptions limit 1;
$$;
grant execute on function pg_temp.last_seen() to authenticated;

create function pg_temp.device_count() returns bigint language sql security definer as $$
  select count(*) from public.push_subscriptions;
$$;
grant execute on function pg_temp.device_count() to authenticated;

set local role authenticated;

-- ------------------------------------------------------------ Responder
select pg_temp.act_as('leo');
select lives_ok(
  $$insert into public.push_subscriptions (endpoint, p256dh, auth, device_name)
    values ('https://push.example/leo', 'key', 'secret', 'iPhone · Safari')$$,
  'the responder adds a device'
);
select is(
  (select participant_id from public.push_subscriptions),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'it is his, without saying so'
);
select pg_temp.age_devices();
select lives_ok(
  $$insert into public.push_subscriptions (endpoint, p256dh, auth, device_name)
    values ('https://push.example/leo', 'new-key', 'new-secret', 'iPhone · Safari')
    on conflict (endpoint) do update
      set p256dh = excluded.p256dh, auth = excluded.auth, device_name = excluded.device_name$$,
  'he refreshes it with an upsert on the endpoint'
);
select is((select p256dh from public.push_subscriptions), 'new-key', 'with the new keys');
select ok(pg_temp.last_seen() > now() - interval '1 minute', 'and the refresh moves last_seen_at');
select throws_ok(
  $$update public.push_subscriptions set last_seen_at = now() - interval '1 year'$$,
  '42501', null, 'never to a time of his choosing'
);
select throws_ok(
  $$insert into public.push_subscriptions (endpoint, p256dh, auth, device_name)
    values ('http://push.example/plain', 'key', 'secret', 'Mac · Chrome')$$,
  '23514', null, 'a push endpoint is https'
);
select throws_ok(
  $$insert into public.push_subscriptions (participant_id, endpoint, p256dh, auth, device_name)
    values ('33333333-3333-3333-3333-333333333333', 'https://push.example/x', 'k', 's', 'Mac')$$,
  '42501', null, 'he cannot add one for someone else'
);

-- ------------------------------------------------------------ Another responder
select pg_temp.act_as('sacha');
select is((select count(*) from public.push_subscriptions), 0::bigint, 'another responder sees none of his');
delete from public.push_subscriptions;
select is(pg_temp.device_count(), 1::bigint, 'nor removes them');

-- ------------------------------------------------------------ User
select pg_temp.act_as('camille');
select is((select count(*) from public.push_subscriptions), 0::bigint, 'the user reads nothing');
select throws_ok(
  $$insert into public.push_subscriptions (endpoint, p256dh, auth, device_name)
    values ('https://push.example/camille', 'key', 'secret', 'iPhone · Safari')$$,
  '42501', null, 'and writes nothing'
);
delete from public.push_subscriptions;
select is(pg_temp.device_count(), 1::bigint, 'nor deletes anything');

-- ------------------------------------------------------------ Visitors
set local role anon;
select throws_ok($$select * from public.push_subscriptions$$, '42501', null, 'a visitor has no access');

select * from finish();
rollback;
