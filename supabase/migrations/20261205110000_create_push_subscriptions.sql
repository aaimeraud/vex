-- Push subscriptions (GDEV-109): the responder's devices that receive
-- notifications. One row per browser subscription, identified by its
-- endpoint (the push service's URL for that device). The user has none and
-- sees none. See content/docs/notifications.mdx.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  -- The browser's keys: the server encrypts each payload for this device.
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  -- « iPhone · Safari »: tells the devices apart in the settings.
  device_name text not null check (length(device_name) between 1 and 80),
  created_at timestamptz not null default now(),
  -- Refreshed at each launch of the app: an old one is a device not used.
  last_seen_at timestamptz not null default now()
);

comment on table public.push_subscriptions is
  'The responder''s devices subscribed to Web Push. Read for sending with the service_role key only.';

create index push_subscriptions_participant_id_idx on public.push_subscriptions (participant_id);

revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth, device_name) on public.push_subscriptions to authenticated;
-- An upsert on endpoint rewrites every column it sends, the endpoint
-- included (PostgREST sets it to itself); the trigger below moves
-- last_seen_at, so the browser never sends a time of its own.
grant update (endpoint, p256dh, auth, device_name) on public.push_subscriptions to authenticated;

create function private.touch_push_subscription()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.last_seen_at := clock_timestamp();
  return new;
end;
$$;

create trigger push_subscriptions_touch
  before update on public.push_subscriptions
  for each row execute function private.touch_push_subscription();

alter table public.push_subscriptions enable row level security;

create policy "The responder reads his own devices"
  on public.push_subscriptions for select
  to authenticated
  using ((select private.is_responder()) and participant_id = (select auth.uid()));

create policy "The responder adds his own devices"
  on public.push_subscriptions for insert
  to authenticated
  with check ((select private.is_responder()) and participant_id = (select auth.uid()));

create policy "The responder refreshes his own devices"
  on public.push_subscriptions for update
  to authenticated
  using ((select private.is_responder()) and participant_id = (select auth.uid()))
  with check ((select private.is_responder()) and participant_id = (select auth.uid()));

create policy "The responder removes his own devices"
  on public.push_subscriptions for delete
  to authenticated
  using ((select private.is_responder()) and participant_id = (select auth.uid()));
