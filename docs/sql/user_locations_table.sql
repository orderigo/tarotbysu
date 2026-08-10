-- SQL for creating user_locations table in Supabase
-- This table stores user-generated 360 panoramic images

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create user_locations table
CREATE TABLE IF NOT EXISTS user_locations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  location_name TEXT NOT NULL,
  era TEXT,
  image_url TEXT NOT NULL,
  cloudinary_public_id TEXT,
  prompt_used TEXT,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  type TEXT NOT NULL DEFAULT '360_panorama',
  metadata JSONB,
  is_favorite BOOLEAN DEFAULT FALSE,
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create index for user_id for faster queries
CREATE INDEX IF NOT EXISTS idx_user_locations_user_id ON user_locations(user_id);

-- Create index for type
CREATE INDEX IF NOT EXISTS idx_user_locations_type ON user_locations(type);

-- Create index for generated_at for sorting
CREATE INDEX IF NOT EXISTS idx_user_locations_generated_at ON user_locations(generated_at DESC);

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_user_locations_updated_at
  BEFORE UPDATE ON user_locations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Create a function to increment view count
CREATE OR REPLACE FUNCTION increment_view_count(location_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE user_locations 
  SET view_count = view_count + 1, updated_at = NOW()
  WHERE id = location_id;
END;
$$ language 'plpgsql';

-- Grant permissions (run this in Supabase SQL editor)
-- GRANT ALL ON TABLE user_locations TO authenticated;
-- GRANT ALL ON TABLE user_locations TO service_role;

-- Create a view for public access (optional)
CREATE VIEW IF NOT EXISTS public_user_locations AS
SELECT 
  id,
  user_id,
  location_name,
  era,
  image_url,
  type,
  generated_at,
  created_at
FROM user_locations
WHERE type = '360_panorama';

-- Grant public read access
-- GRANT SELECT ON public_user_locations TO anon;
