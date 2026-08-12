-- Profile feature setup for Portal World / 8th Wall.
-- Run in Supabase Dashboard > SQL Editor after enabling Email/Password Auth.
-- This script is idempotent and supports:
--   - Profile Email / Role / Member Since fields
--   - My Captures & 3D Models rows
--   - Row Level Security for each user's own profile/captures

create extension if not exists "uuid-ossp";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'viewer' check (role in ('viewer', 'editor', 'admin')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_locations (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  location_name text not null default 'Captured Image',
  era text,
  image_url text,
  model_url text,
  cloudinary_public_id text,
  prompt_used text,
  generated_at timestamptz not null default now(),
  type text not null default '360_panorama',
  metadata jsonb not null default '{}'::jsonb,
  is_favorite boolean not null default false,
  view_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_locations_has_media check (
    image_url is not null
    or model_url is not null
    or metadata ? 'tripo_splat_world'
  )
);

-- Make older installs compatible with Profile model-only cards.
alter table public.user_locations alter column image_url drop not null;
alter table public.user_locations add column if not exists model_url text;
alter table public.user_locations alter column metadata set default '{}'::jsonb;
update public.user_locations set metadata = '{}'::jsonb where metadata is null;
alter table public.user_locations alter column metadata set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_locations_has_media'
      and conrelid = 'public.user_locations'::regclass
  ) then
    alter table public.user_locations
      add constraint user_locations_has_media check (
        image_url is not null
        or model_url is not null
        or metadata ? 'tripo_splat_world'
      ) not valid;
  end if;
end $$;

create index if not exists idx_profiles_email on public.profiles(email);
create index if not exists idx_user_locations_user_id on public.user_locations(user_id);
create index if not exists idx_user_locations_type on public.user_locations(type);
create index if not exists idx_user_locations_generated_at on public.user_locations(generated_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_user_locations_updated_at on public.user_locations;
create trigger set_user_locations_updated_at
  before update on public.user_locations
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, role, status)
  values (
    new.id,
    new.email,
    case when new.email = 'shweaung4u@gmail.com' then 'admin' else 'viewer' end,
    'active'
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case
          when public.profiles.role = 'admin' then 'admin'
          else excluded.role
        end,
        status = 'active',
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, email, role, status, created_at, updated_at)
select
  users.id,
  users.email,
  case when users.email = 'shweaung4u@gmail.com' then 'admin' else 'viewer' end,
  'active',
  coalesce(users.created_at, now()),
  now()
from auth.users users
on conflict (id) do update
  set email = excluded.email,
      role = case
        when public.profiles.role = 'admin' or excluded.email = 'shweaung4u@gmail.com' then 'admin'
        else public.profiles.role
      end,
      status = coalesce(public.profiles.status, 'active'),
      updated_at = now();

alter table public.profiles enable row level security;
alter table public.user_locations enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

drop policy if exists "Users can read own captures" on public.user_locations;
create policy "Users can read own captures"
  on public.user_locations
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create own captures" on public.user_locations;
create policy "Users can create own captures"
  on public.user_locations
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own captures" on public.user_locations;
create policy "Users can update own captures"
  on public.user_locations
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own captures" on public.user_locations;
create policy "Users can delete own captures"
  on public.user_locations
  for delete
  to authenticated
  using (auth.uid() = user_id);
