-- AR Objects: add preview image + affiliate link support.
-- Idempotent migration. Run in Supabase Dashboard > SQL Editor.
-- Supports the modern AR Object Placement card UI:
--   - preview_image_url: thumbnail/preview shown on each object card
--   - affiliate_url:     buy link surfaced on the card + admin grid
--   - updated_at:        kept fresh by the existing trigger

alter table public.ar_objects
  add column if not exists preview_image_url text;

alter table public.ar_objects
  add column if not exists affiliate_url text;

-- Backfill: keep existing NULL defaults consistent.
update public.ar_objects
  set affiliate_url = ''
  where affiliate_url is null;

comment on column public.ar_objects.preview_image_url is
  'Optional preview image URL (jpg/png/webp) shown on the AR object placement card. Falls back to the 3D model render or a placeholder.';
comment on column public.ar_objects.affiliate_url is
  'Optional affiliate buy link shown on the AR object card and admin grid.';
