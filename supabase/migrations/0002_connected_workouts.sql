-- FitMe connected workout system: exercise video library, media preferences, music connections,
-- playlists, device preferences and workout media sessions. Every table has RLS on.
-- Provider secrets (Apple private key, Spotify client secret) are NEVER stored in tables: they live in
-- Edge Function secrets only.

create table if not exists public.exercise_videos (
  id text primary key,
  name text not null,
  exercises text[] not null default '{}',
  muscle_group text,
  difficulty text check (difficulty in ('beginner','intermediate','advanced')),
  trainer_gender text check (trainer_gender in ('female','male')),
  video_url text not null,
  thumbnail_url text,
  front_view_url text,
  side_view_url text,
  instructions text[] not null default '{}',
  reps text,
  duration_seconds int,
  rest_seconds int,
  equipment text[] not null default '{}',
  safety text[] not null default '{}',
  license jsonb not null,           -- {name, url, creator, source_url, commercial, editing, streaming, casting}
  published boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.exercise_videos enable row level security;
create index if not exists exercise_videos_exercises_idx on public.exercise_videos using gin (exercises);
create policy exercise_videos_read on public.exercise_videos for select using (published or public.is_admin());
create policy exercise_videos_admin_write on public.exercise_videos for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.user_media_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  preferred_provider text check (preferred_provider in ('apple','spotify','youtube')),
  preferred_playlist text,
  preferred_category text,
  music_enabled boolean not null default false,
  volume int check (volume between 0 and 100),
  duck_music boolean not null default true,
  video_quality text not null default 'auto' check (video_quality in ('auto','720','480')),
  captions boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- encrypted_refresh_token is written only by an Edge Function using the service role, encrypted with a key held in
-- Edge Function secrets. Clients can never read or write that column (column privileges revoked below).
-- The current web build keeps the Spotify PKCE refresh token on the device and leaves this column empty.
create table if not exists public.user_music_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null check (provider in ('apple','spotify','youtube')),
  provider_user_id text,
  encrypted_refresh_token text,
  connection_status text not null default 'connected' check (connection_status in ('connected','expired','revoked')),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);
-- A column-level revoke does not override Supabase's default table-level grants, so take the table grants away
-- and grant back every column except the token.
revoke select, insert, update on public.user_music_connections from anon, authenticated;
grant select (id, user_id, provider, provider_user_id, connection_status, connected_at, updated_at) on public.user_music_connections to authenticated;
grant insert (user_id, provider, provider_user_id, connection_status) on public.user_music_connections to authenticated;
grant update (provider_user_id, connection_status, updated_at) on public.user_music_connections to authenticated;

create table if not exists public.user_workout_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null check (provider in ('apple','spotify','youtube')),
  playlist_id text not null,
  playlist_name text,
  category text not null check (category in ('motiv','hi','cardio','str','yoga','med','relax')),
  created_at timestamptz not null default now(),
  unique (user_id, provider, playlist_id, category)
);
create index if not exists user_workout_playlists_user_idx on public.user_workout_playlists (user_id, category);

create table if not exists public.user_device_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  preferred_output text check (preferred_output in ('local','cast','airplay','bluetooth')),
  preferred_cast_type text check (preferred_cast_type in ('default_receiver','fitme_receiver')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_media_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  workout_id text not null,
  current_exercise_id text,
  elapsed_seconds int not null default 0 check (elapsed_seconds >= 0),
  workout_status text not null default 'active' check (workout_status in ('active','paused','completed','abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workout_media_sessions_user_idx on public.workout_media_sessions (user_id, updated_at desc);

do $$ declare t text; begin
  foreach t in array array['user_media_preferences','user_music_connections','user_workout_playlists','user_device_preferences','workout_media_sessions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_own', t);
  end loop;
end $$;

-- Seed for exercise_videos: run `node scripts/video-catalog.mjs --sql > seed.sql` and apply it, or edit rows in the
-- Supabase table editor as an admin. The app reads data/videos.json today and can switch to this table later.
