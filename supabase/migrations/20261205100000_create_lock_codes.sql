-- Lock code (GDEV-107): an optional 4-digit code that hides the app from
-- passers-by. A screen lock, not an account password: the session stays
-- open behind it. See content/docs/verrouillage.mdx.

create extension if not exists pgcrypto with schema extensions;

create table public.lock_codes (
  participant_id uuid primary key references auth.users (id) on delete cascade,
  -- bcrypt (pgcrypto's crypt() with gen_salt('bf')): slow on purpose, so
  -- the 10 000 possible codes cannot be tried quickly from a stolen hash.
  code_hash text not null,
  -- Wrong codes in a row, every device together. At 5 the device signs out
  -- and the code refuses everything until a password sign-in.
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  last_attempt_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.lock_codes is
  'Each participant''s lock code hash. Never readable: only the functions below touch it.';

-- No grant and no policy: neither the hash nor the counter is ever readable
-- through the API, even by its owner. RLS is on in case a grant is ever added.
revoke all on public.lock_codes from anon, authenticated;
alter table public.lock_codes enable row level security;

-- How many wrong codes in a row sign the device out.
create function private.lock_max_attempts()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

-- Whether the caller's session comes from a password sign-in in the last 30
-- seconds. A Server Action that has just checked the account password signs
-- in on a fresh, cookie-less client and calls the function with that session
-- within a second or two: someone who only has the open session behind the
-- lock cannot. The window is short so that the participant's own session,
-- right after signing in, qualifies for half a minute at most.
create function private.recent_password_sign_in()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as method
    where method ->> 'method' = 'password'
      and to_timestamp((method ->> 'timestamp')::bigint) > now() - interval '30 seconds'
  );
$$;

-- ---------------------------------------------------------------------------
-- has_lock_code: whether the caller has a code (the hash stays hidden)
-- ---------------------------------------------------------------------------

create function public.has_lock_code()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.lock_codes where participant_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- set_lock_code: define it, or change it with a fresh password sign-in
-- ---------------------------------------------------------------------------

create function public.set_lock_code(code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  if code is null or code !~ '^[0-9]{4}$' then
    raise exception 'the code is 4 digits' using errcode = 'check_violation';
  end if;
  -- Changing a code needs the account password; the first one does not.
  if exists (select 1 from public.lock_codes where participant_id = auth.uid())
     and not private.recent_password_sign_in() then
    raise exception 'password required' using errcode = 'insufficient_privilege';
  end if;
  -- Locked out: only a password sign-in on the login page (which resets the
  -- counter) opens the way again, not a change of code.
  if exists (
    select 1 from public.lock_codes
    where participant_id = auth.uid() and failed_attempts >= private.lock_max_attempts()
  ) then
    raise exception 'locked out' using errcode = 'insufficient_privilege';
  end if;

  insert into public.lock_codes (participant_id, code_hash)
  values (auth.uid(), extensions.crypt(code, extensions.gen_salt('bf')))
  on conflict (participant_id) do update
    set code_hash = excluded.code_hash,
        failed_attempts = 0,
        last_attempt_at = null,
        updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- remove_lock_code: with a fresh password sign-in
-- ---------------------------------------------------------------------------

create function public.remove_lock_code()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.recent_password_sign_in() then
    raise exception 'password required' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.lock_codes
    where participant_id = auth.uid() and failed_attempts >= private.lock_max_attempts()
  ) then
    raise exception 'locked out' using errcode = 'insufficient_privilege';
  end if;
  delete from public.lock_codes where participant_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- verify_lock_code
-- ---------------------------------------------------------------------------

-- status:
--   ok          the code is right; the counter goes back to 0
--   wrong       a wrong code; attempts_left says how many remain
--   locked_out  no attempt left: the device must sign out
--   too_fast    less than a second since the last attempt; not counted
--   no_code     the caller has no code
create function public.verify_lock_code(code text)
returns table (status text, attempts_left integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  lock_row public.lock_codes;
  max_attempts constant integer := private.lock_max_attempts();
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  -- FOR UPDATE: two devices checking at once wait for each other, so the
  -- counter and the one-second limit are never read stale.
  select * into lock_row from public.lock_codes where participant_id = auth.uid() for update;
  if not found then
    return query select 'no_code'::text, 0;
    return;
  end if;

  if lock_row.failed_attempts >= max_attempts then
    return query select 'locked_out'::text, 0;
    return;
  end if;

  if lock_row.last_attempt_at is not null and lock_row.last_attempt_at > clock_timestamp() - interval '1 second' then
    return query select 'too_fast'::text, max_attempts - lock_row.failed_attempts;
    return;
  end if;

  if code is not null and extensions.crypt(code, lock_row.code_hash) = lock_row.code_hash then
    update public.lock_codes
      set failed_attempts = 0, last_attempt_at = clock_timestamp()
      where participant_id = auth.uid();
    return query select 'ok'::text, max_attempts;
    return;
  end if;

  update public.lock_codes
    set failed_attempts = failed_attempts + 1, last_attempt_at = clock_timestamp()
    where participant_id = auth.uid();
  if lock_row.failed_attempts + 1 >= max_attempts then
    return query select 'locked_out'::text, 0;
  else
    return query select 'wrong'::text, max_attempts - lock_row.failed_attempts - 1;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- record_lock_password_failure: a wrong account password counts too
-- ---------------------------------------------------------------------------

-- Changing or removing the code checks the account password. From behind the
-- lock, that check would let someone guess the password: each wrong one
-- counts as a wrong code, so the same 5 attempts cover both. Callable
-- directly, it can only add an error, never remove one.
create function public.record_lock_password_failure()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempts integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  update public.lock_codes
    set failed_attempts = least(failed_attempts + 1, private.lock_max_attempts()),
        last_attempt_at = clock_timestamp()
    where participant_id = auth.uid()
    returning failed_attempts into attempts;
  -- No code: nothing is locked, so nothing to count.
  return private.lock_max_attempts() - coalesce(attempts, 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- reset_lock_attempts: after a password sign-in
-- ---------------------------------------------------------------------------

-- Called right after signing in with the password (landingPath). The JWT
-- proves that sign-in, so the open session behind a lock cannot reset its
-- own counter.
create function public.reset_lock_attempts()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.recent_password_sign_in() then
    return;
  end if;
  update public.lock_codes
    set failed_attempts = 0, last_attempt_at = null
    where participant_id = auth.uid() and failed_attempts > 0;
end;
$$;

revoke execute on function private.lock_max_attempts() from public;
revoke execute on function private.recent_password_sign_in() from public;
revoke execute on function public.has_lock_code() from public, anon;
revoke execute on function public.set_lock_code(text) from public, anon;
revoke execute on function public.remove_lock_code() from public, anon;
revoke execute on function public.verify_lock_code(text) from public, anon;
revoke execute on function public.reset_lock_attempts() from public, anon;
revoke execute on function public.record_lock_password_failure() from public, anon;
grant execute on function public.has_lock_code() to authenticated;
grant execute on function public.set_lock_code(text) to authenticated;
grant execute on function public.remove_lock_code() to authenticated;
grant execute on function public.verify_lock_code(text) to authenticated;
grant execute on function public.reset_lock_attempts() to authenticated;
grant execute on function public.record_lock_password_failure() to authenticated;
