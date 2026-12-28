-- Activity log, and still images from the Videos page.
-- Additive only: one new table, and one new column with a default. Existing values don't change.
-- Applied to production on 2026-12-28 (backup taken, existing rows verified identical).

BEGIN;

-- What venues do in the admin: one row per venue, login, day and action, with a count.
-- Never what they typed. Rows older than 12 months are deleted by the API (see docs/ACTIVITY.md).
CREATE TABLE public.activity_log (
    venue_id integer NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    user_id integer,                                -- null when there is no login, e.g. a download link
    day date NOT NULL,                              -- UK date
    action character varying(80) NOT NULL,          -- e.g. 'menus/update_menu', 'open/videos'
    count integer DEFAULT 1 NOT NULL,
    CONSTRAINT activity_log_once UNIQUE NULLS NOT DISTINCT (venue_id, user_id, day, action)
);
CREATE INDEX idx_activity_log_day ON public.activity_log USING btree (day);

-- 'image' is a still of the finished design, made by the same worker.
ALTER TABLE public.videos ADD COLUMN kind character varying(10) DEFAULT 'video' NOT NULL
    CONSTRAINT videos_kind CHECK (kind IN ('video', 'image'));

COMMIT;

-- Undo:
-- DROP TABLE public.activity_log;
-- ALTER TABLE public.videos DROP COLUMN kind;
