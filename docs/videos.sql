-- Videos: tables for the /api/videos routes and the video worker.
-- Additive only: no existing table or row changes.
-- Applied to production on 2026-12-28 (backup taken, existing rows verified identical).

BEGIN;

-- One row per video a venue has asked for.
CREATE TABLE public.videos (
    id serial PRIMARY KEY,
    venue_id integer NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    origin character varying(40) NOT NULL,          -- which machine took the request (VIDEO_ORIGIN); its own worker makes it
    template character varying(40) NOT NULL,
    content jsonb NOT NULL,                         -- checked wording and picture position
    photo_path character varying(255) NOT NULL,     -- relative to VIDEO_ROOT
    status character varying(20) DEFAULT 'queued' NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    error text,                                     -- for us, never shown to the venue
    file_path character varying(255),               -- finished video, relative to VIDEO_ROOT
    file_bytes integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    expires_at timestamp with time zone,            -- shown to the venue; nothing deletes it yet
    CONSTRAINT videos_status CHECK (status IN ('queued', 'rendering', 'ready', 'failed'))
);
CREATE INDEX idx_videos_venue ON public.videos USING btree (venue_id, origin, created_at);
-- A venue can only have one video waiting or being made, whatever the API does.
CREATE UNIQUE INDEX idx_videos_one_active ON public.videos USING btree (venue_id, origin)
    WHERE status IN ('queued', 'rendering');

-- The one photo a venue currently has uploaded for its videos.
CREATE TABLE public.video_photos (
    venue_id integer NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    origin character varying(40) NOT NULL,
    storage_path character varying(255) NOT NULL,   -- relative to VIDEO_ROOT
    width integer NOT NULL,
    height integer NOT NULL,
    upload_day date NOT NULL,                       -- with upload_count: limits uploads per day
    upload_count integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    PRIMARY KEY (venue_id, origin)
);

-- Changes a venue's allowance for a limited feature (see utils/allowance.js).
-- No row means the feature's normal limit. A payment system can add rows here later.
CREATE TABLE public.venue_allowances (
    id serial PRIMARY KEY,
    venue_id integer NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    feature character varying(40) NOT NULL,         -- e.g. 'videos'
    amount integer NOT NULL CHECK (amount >= 0),    -- replaces the normal limit per period
    source character varying(40) DEFAULT 'manual' NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone,               -- null: until removed
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX idx_venue_allowances ON public.venue_allowances USING btree (venue_id, feature);

COMMIT;

-- Last step, once the API, the worker and the admin are live:
-- UPDATE venues SET admin_features = array_append(admin_features, 'videos')
--  WHERE id = 2 AND NOT 'videos' = ANY(admin_features);

-- Undo (the files stay on disk):
-- UPDATE venues SET admin_features = array_remove(admin_features, 'videos');
-- DROP TABLE public.videos, public.video_photos, public.venue_allowances;
