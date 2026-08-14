-- Default 360 panoramas + custom panorama uploads (Pano Upload Mode).
-- Idempotent migration. Run in Supabase Dashboard > SQL Editor.
-- Supports the Default Pano section (5 curated panoramas) in 360 Tour Mode
-- and the admin/panoupload route for uploading custom panoramas with a
-- transaction time (e.g. "1885", "Rainy season 1900").

create table if not exists public.default_panoramas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  image_url text not null,
  transaction_time text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_default_panoramas_sort
  on public.default_panoramas(sort_order asc, created_at desc);

create table if not exists public.user_panoramas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Custom Panorama',
  description text,
  image_url text not null,
  transaction_time text,
  cloudinary_public_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_panoramas_user_id
  on public.user_panoramas(user_id);

alter table public.default_panoramas enable row level security;
alter table public.user_panoramas enable row level security;

-- Everyone can browse the curated Default Pano catalog.
drop policy if exists "Anyone can read default panoramas" on public.default_panoramas;
create policy "Anyone can read default panoramas"
  on public.default_panoramas
  for select
  using (true);

-- Only the configured admin email can manage the Default Pano catalog.
drop policy if exists "Only configured admin can insert default panoramas" on public.default_panoramas;
create policy "Only configured admin can insert default panoramas"
  on public.default_panoramas
  for insert
  to authenticated
  with check ((auth.jwt() ->> 'email') = 'shweaung4u@gmail.com');

drop policy if exists "Only configured admin can update default panoramas" on public.default_panoramas;
create policy "Only configured admin can update default panoramas"
  on public.default_panoramas
  for update
  to authenticated
  using ((auth.jwt() ->> 'email') = 'shweaung4u@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'shweaung4u@gmail.com');

drop policy if exists "Only configured admin can delete default panoramas" on public.default_panoramas;
create policy "Only configured admin can delete default panoramas"
  on public.default_panoramas
  for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = 'shweaung4u@gmail.com');

-- A logged-in user can read/manage only their own uploaded panoramas.
drop policy if exists "Users can read own panoramas" on public.user_panoramas;
create policy "Users can read own panoramas"
  on public.user_panoramas
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own panoramas" on public.user_panoramas;
create policy "Users can insert own panoramas"
  on public.user_panoramas
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own panoramas" on public.user_panoramas;
create policy "Users can update own panoramas"
  on public.user_panoramas
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own panoramas" on public.user_panoramas;
create policy "Users can delete own panoramas"
  on public.user_panoramas
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Storage bucket for direct panorama uploads (Pano Upload Mode).
insert into storage.buckets (id, name, public)
  values ('panoramas', 'panoramas', true)
  on conflict (id) do nothing;

drop policy if exists "Anyone can read panorama uploads" on storage.objects;
create policy "Anyone can read panorama uploads"
  on storage.objects
  for select
  using (bucket_id = 'panoramas');

drop policy if exists "Authenticated users can upload panoramas" on storage.objects;
create policy "Authenticated users can upload panoramas"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'panoramas');

drop policy if exists "Users can delete own panorama uploads" on storage.objects;
create policy "Users can delete own panorama uploads"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'panoramas' and owner = auth.uid());

comment on table public.default_panoramas is
  'Curated Default Pano catalog (up to 5 panoramas) shown in 360 Tour Mode.';
comment on table public.user_panoramas is
  'Per-user custom 360 panoramas uploaded via the admin/panoupload route.';
