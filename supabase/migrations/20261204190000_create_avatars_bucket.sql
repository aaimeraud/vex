-- Profile photos (GDEV-105): a public bucket, so an <img> reads a photo
-- without a token, where each participant writes only in their own folder,
-- <user_id>/. The browser sends a 256 px square (WebP, or PNG where it
-- cannot encode WebP): 1 MiB is far above that.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/png']);

-- storage.foldername('<id>/avatar') = {<id>}: the first folder of the
-- path must be the caller's id. Reading goes through the public URL, which
-- skips RLS; the select policy is for the API's upsert (it reads the row it
-- replaces).
create policy "Participants read their own avatar folder"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Participants add a photo to their own folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Participants replace a photo in their own folder"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Participants remove a photo from their own folder"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
