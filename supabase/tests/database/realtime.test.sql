-- Realtime: the tables the clients listen to are in the publication.
-- conversation_reads joins it with GDEV-99, for the live "Lu".
begin;
create extension if not exists pgtap with schema extensions;

select plan(3);

select is(
  array(select tablename::text from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public'
        order by tablename),
  array['conversation_reads', 'conversations', 'messages'],
  'conversations, messages and read rows are published to Realtime'
);

-- Postgres Changes runs each row through the subscriber's RLS: both tables
-- must keep it on, or every subscriber would receive every row.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.messages'::regclass),
  'messages keeps RLS on'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.conversations'::regclass),
  'conversations keeps RLS on'
);

select * from finish();
rollback;
