-- Supabase performance optimization for Portal World / 8th Wall.
-- Idempotent. Run in Supabase Dashboard > SQL Editor after the base schema
-- (docs/supabase-setup.sql + docs/sql/profile_setup.sql).

-- ---------------------------------------------------------------------------
-- Indexes: serve the common Profile / My Captures queries directly.
--
-- The list view filters by user_id and orders by generated_at desc. The
-- single-column idx_user_locations_generated_at index is not usable together
-- with the user_id filter, so Postgres did a sort on every page load. A
-- composite index covers both the filter and the sort.
-- ---------------------------------------------------------------------------
create index if not exists idx_user_locations_user_generated
  on public.user_locations (user_id, generated_at desc);

-- The typed-capture list filters user_id + type IN (...) and orders by
-- generated_at desc. A (user_id, type, generated_at desc) index covers that
-- path used by getMyLocations().
create index if not exists idx_user_locations_user_type_generated
  on public.user_locations (user_id, type, generated_at desc);

-- Drop the now-redundant single-column generated_at index; the composite
-- indexes above supersede it for ordering within a user's captures.
drop index if exists public.idx_user_locations_generated_at;

-- ---------------------------------------------------------------------------
-- ar_objects is read on every app load (default AR catalog) ordered by
-- created_at desc. Add an index for the default ordering so the public read
-- avoids an explicit sort.
-- ---------------------------------------------------------------------------
create index if not exists idx_ar_objects_created_at
  on public.ar_objects (created_at desc);

-- ---------------------------------------------------------------------------
-- default_panoramas is read by every 360 Tour Mode session, ordered by
-- sort_order then created_at desc with an is_active filter. A partial index on
-- active rows only keeps it tiny and fast.
-- ---------------------------------------------------------------------------
create index if not exists idx_default_panoramas_active_sort
  on public.default_panoramas (sort_order desc, created_at desc)
  where is_active = true;

-- ---------------------------------------------------------------------------
-- Consolidate the duplicate handle_new_user trigger function.
--
-- Both docs/supabase-setup.sql and docs/sql/profile_setup.sql define
-- public.handle_new_user(); the profile_setup version is stricter (preserves
-- an existing admin role). Recreate it once here so the latest, safest
-- definition wins regardless of script run order.
-- ---------------------------------------------------------------------------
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

-- Re-bind the trigger to the canonical function definition.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- updated_at helper consolidation: keep one shared function referenced by both
-- profiles and user_locations triggers (avoids the duplicate
-- update_updated_at_column() defined in user_locations_table.sql).
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists update_user_locations_updated_at on public.user_locations;
create trigger update_user_locations_updated_at
  before update on public.user_locations
  for each row execute function public.set_updated_at();
