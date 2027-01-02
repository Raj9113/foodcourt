-- =====================================================================
-- 004_menu_descriptions_and_storage.sql
-- Adds menu_items.description, updates menu_items_guard(), seeds default
-- dish descriptions, and configures public menu-images Storage bucket.
-- =====================================================================

alter table public.menu_items
  add column if not exists description text;

create or replace function public.menu_items_guard()
returns trigger language plpgsql set search_path = public
as $$
begin
  if not public.is_trusted() and
     row(new.code, new.name, new.portion, new.price, new.station, new.service_type, new.is_active,
         new.evening_only, new.wastage_pct, new.sort_order, new.image_url, new.description)
     is distinct from
     row(old.code, old.name, old.portion, old.price, old.station, old.service_type, old.is_active,
         old.evening_only, old.wastage_pct, old.sort_order, old.image_url, old.description) then
    raise exception 'Only the owner can edit menu items (staff may toggle availability)' using errcode = '42501';
  end if;
  return new;
end $$;

update public.menu_items
set description = case code
  when 'PANI_PURI'     then 'Crisp hollow puris filled with spiced potato-chana mash, tangy imli chutney & chilled mint jaljeera.'
  when 'BHUNJA'        then 'Crunchy roasted murmura, spiced chana & peanuts tossed fresh with chopped onion, tomato, coriander & mustard oil.'
  when 'PAPRI_CHAAT'   then 'Golden crispy papri layered with chilled whipped dahi, tangy tamarind-date chutney, masala potato & fine sev.'
  when 'TEA_REGULAR'   then 'Kadak Indian street chai brewed slow with crushed ginger, green cardamom & rich creamy milk.'
  when 'PLAIN_SAMOSA'  then 'Flaky golden pastry stuffed with roasted cumin-coriander spiced potatoes, served hot with mint & imli chutneys.'
  when 'SAMOSA_CHAAT'  then 'Two crushed hot samosas topped with simmering masala chole, sweet dahi, zesty chutneys & crunchy sev.'
  when 'BREAD_PAKODA'  then 'Soft bread stuffed with spiced potato masala, dipped in seasoned besan batter & fried crisp to order.'
  when 'CHOLE_BHATURE' then 'Two fluffy golden bhaturas served with rich Amritsari-style spiced kabuli chana, pickled onions & green chilli.'
  when 'SPECIAL_TEA'   then 'Aromatic masala kulhad chai infused with extra elaichi & ginger, served steaming hot in an earthy clay kulhad.'
  when 'MANCHURIAN'    then 'Crispy mixed-vegetable dumplings tossed in a fiery wok-seared garlic, soy & spring-onion Indo-Chinese gravy.'
  when 'PERA'          then 'Melt-in-mouth traditional slow-cooked khoya peras delicately scented with green cardamom.'
  else description
end
where description is null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

drop policy if exists menu_images_public_read on storage.objects;
create policy menu_images_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'menu-images');

drop policy if exists menu_images_owner_insert on storage.objects;
create policy menu_images_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-images' and (select public.is_owner()));

drop policy if exists menu_images_owner_update on storage.objects;
create policy menu_images_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'menu-images' and (select public.is_owner()))
  with check (bucket_id = 'menu-images' and (select public.is_owner()));

drop policy if exists menu_images_owner_delete on storage.objects;
create policy menu_images_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-images' and (select public.is_owner()));

notify pgrst, 'reload schema';
