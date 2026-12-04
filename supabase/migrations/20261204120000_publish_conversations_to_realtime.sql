-- Realtime (GDEV-98): clients listen to new and changed messages, and to
-- conversations that appear, change or disappear.
--
-- Postgres Changes checks each row against the subscriber's RLS before
-- sending it, for inserts and updates. Deletes are not filtered by RLS: with
-- the default replica identity they only carry the primary key, so a
-- subscriber learns at most the id of a deleted conversation.
alter publication supabase_realtime add table public.messages, public.conversations;
