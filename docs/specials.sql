-- Specials: tables for the /api/specials routes.
-- Additive only: no existing table or row changes.
-- Applied to production on 2026-12-27 (backup taken, existing rows verified identical).

BEGIN;

CREATE TABLE public.specials (
    id serial PRIMARY KEY,
    venue_id integer NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    title character varying(255) NOT NULL,
    description text,
    availability character varying(255),            -- how long it runs, typed by the venue
    is_active boolean DEFAULT true NOT NULL,        -- false hides it from the website
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_specials_venue ON public.specials USING btree (venue_id);

CREATE TABLE public.special_images (
    id serial PRIMARY KEY,
    special_id integer NOT NULL REFERENCES public.specials(id) ON DELETE CASCADE,
    storage_path character varying(255) NOT NULL,   -- relative to MEDIA_ROOT
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_special_images_special ON public.special_images USING btree (special_id);

COMMIT;

-- Last step, once the API, the admin and the Inglenook site are live:
-- switch specials on for the Inglenook only (venue 2).
-- UPDATE venues SET admin_features = array_append(admin_features, 'specials')
--  WHERE id = 2 AND NOT 'specials' = ANY(admin_features);

-- Undo (deletes every special; the picture files stay on disk):
-- UPDATE venues SET admin_features = array_remove(admin_features, 'specials') WHERE id = 2;
-- DROP TABLE public.special_images;
-- DROP TABLE public.specials;
