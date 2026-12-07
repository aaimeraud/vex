-- lock_codes: the lock code's hash is never readable; the functions count
-- wrong codes for every device together, allow one attempt per second, and
-- reset the counter on a right code or a password sign-in.
-- Camille and Sacha are two users.
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

insert into auth.users (id, email, raw_app_meta_data, aud, role)
values
  ('22222222-2222-2222-2222-222222222222', 'camille@vex.test', '{}', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'sacha@vex.test', '{}', 'authenticated', 'authenticated');

-- `signed_in` is when the session's password sign-in happened (the JWT's
-- amr): an old one is the session behind the lock, a fresh one is a Server
-- Action that has just checked the password.
create function pg_temp.act_as(who text, signed_in timestamptz default now() - interval '1 day')
returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', case who when 'camille' then '22222222-2222-2222-2222-222222222222'
                    else '33333333-3333-3333-3333-333333333333' end,
    'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from signed_in)::bigint))
  )::text, true);
$$;
grant execute on function pg_temp.act_as(text, timestamptz) to authenticated;

-- What the table holds, whatever the caller may read.
create function pg_temp.lock_row() returns public.lock_codes language sql security definer as $$
  select * from public.lock_codes where participant_id = '22222222-2222-2222-2222-222222222222';
$$;
grant execute on function pg_temp.lock_row() to authenticated;

-- A second passes: the last attempt moves back in time.
create function pg_temp.wait_a_second() returns void language sql security definer as $$
  update public.lock_codes set last_attempt_at = last_attempt_at - interval '2 seconds';
$$;
grant execute on function pg_temp.wait_a_second() to authenticated;

create function pg_temp.check(code text) returns text language sql as $$
  select status || ':' || attempts_left from public.verify_lock_code(code);
$$;
grant execute on function pg_temp.check(text) to authenticated;

set local role authenticated;
select pg_temp.act_as('camille');

-- ------------------------------------------------------------ Hidden hash
select is(public.has_lock_code(), false, 'no code to begin with');
select is(pg_temp.check('1234'), 'no_code:0', 'checking without a code says so');
select lives_ok($$select public.set_lock_code('1234')$$, 'the first code needs no password');
select is(public.has_lock_code(), true, 'the code is defined');
select throws_ok($$select * from public.lock_codes$$, '42501', null, 'the table is never readable, even by its owner');
select throws_ok(
  $$update public.lock_codes set failed_attempts = 0$$, '42501', null, 'nor writable'
);
select ok((pg_temp.lock_row()).code_hash like '$2a$%', 'the code is stored as a bcrypt hash');
select isnt((pg_temp.lock_row()).code_hash, '1234', 'never in clear');
select throws_ok($$select public.set_lock_code('12a4')$$, '23514', null, 'a code is 4 digits');
select throws_ok($$select public.set_lock_code('12345')$$, '23514', null, 'exactly 4');

-- ------------------------------------------------------------ Password
select throws_ok(
  $$select public.set_lock_code('9999')$$, '42501', null, 'changing the code needs a fresh password sign-in'
);
select throws_ok($$select public.remove_lock_code()$$, '42501', null, 'removing it too');

-- ------------------------------------------------------------ Counter
select is(pg_temp.check('0000'), 'wrong:4', 'a wrong code leaves 4 attempts');
select is(pg_temp.check('1234'), 'too_fast:4', 'a second attempt within a second is refused, not counted');
select pg_temp.wait_a_second();
select is(pg_temp.check('1234'), 'ok:5', 'the right code is accepted');
select is((pg_temp.lock_row()).failed_attempts, 0, 'and resets the counter');

select pg_temp.wait_a_second();
select pg_temp.check('0000');
select pg_temp.wait_a_second();
select pg_temp.check('0000');
select pg_temp.wait_a_second();
select pg_temp.check('0000');
select pg_temp.wait_a_second();
select is(pg_temp.check('0000'), 'wrong:1', 'the counter adds up');
select pg_temp.wait_a_second();
select is(pg_temp.check('0000'), 'locked_out:0', 'the fifth wrong code locks out');
select pg_temp.wait_a_second();
select is(pg_temp.check('1234'), 'locked_out:0', 'then even the right code is refused, on every device');

-- Locked out, even a fresh password sign-in cannot change or remove the
-- code: only the login page, which resets the counter, opens the way.
select pg_temp.act_as('camille', now());
select throws_ok($$select public.set_lock_code('9999')$$, '42501', null, 'no new code while locked out');
select throws_ok($$select public.remove_lock_code()$$, '42501', null, 'no removing it either');
select pg_temp.act_as('camille');

-- The session behind the lock cannot reset it.
select public.reset_lock_attempts();
select is((pg_temp.lock_row()).failed_attempts, 5, 'an old session cannot reset the counter');

-- A password sign-in does.
select pg_temp.act_as('camille', now());
select public.reset_lock_attempts();
select is((pg_temp.lock_row()).failed_attempts, 0, 'a password sign-in resets the counter');
select pg_temp.wait_a_second();
select is(pg_temp.check('1234'), 'ok:5', 'and the code works again');

-- A wrong account password (changing the code from behind the lock) counts.
select pg_temp.act_as('camille');
select is(public.record_lock_password_failure(), 4, 'a wrong password counts as a wrong code');
select is((pg_temp.lock_row()).failed_attempts, 1, 'in the same counter');

-- The proof of a password sign-in lasts 30 seconds.
select pg_temp.act_as('camille', now() - interval '31 seconds');
select throws_ok(
  $$select public.set_lock_code('9999')$$, '42501', null, 'a sign-in older than 30 s proves nothing'
);

-- ------------------------------------------------------------ Others
select pg_temp.act_as('sacha');
select is(public.has_lock_code(), false, 'another account sees no code of its own');
select is(pg_temp.check('1234'), 'no_code:0', 'and checks nothing against Camille''s');

-- ------------------------------------------------------------ Change, remove
select pg_temp.act_as('camille', now());
select lives_ok($$select public.set_lock_code('5678')$$, 'a fresh password sign-in changes the code');
select lives_ok($$select public.remove_lock_code()$$, 'and removes it');
select is(public.has_lock_code(), false, 'the code is gone');

-- ------------------------------------------------------------ Visitors
set local role anon;
select throws_ok($$select public.verify_lock_code('1234')$$, '42501', null, 'a visitor cannot check a code');
select throws_ok($$select public.set_lock_code('1234')$$, '42501', null, 'nor define one');
select throws_ok($$select public.record_lock_password_failure()$$, '42501', null, 'nor count anything');

select * from finish();
rollback;
