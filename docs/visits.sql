-- Visit totals for the websites (see VISITS.md).
-- Additive only: one new table. Nothing existing changes.
-- Applied to production on 2026-12-28.

BEGIN;

-- One row per venue, day and action, with a count. Nothing about who visited.
-- Rows older than 25 months are deleted by the API.
CREATE TABLE public.visit_log (
    venue_id integer NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    day date NOT NULL,                              -- UK date
    action character varying(80) NOT NULL,          -- e.g. 'from/google', 'page/menus', 'tap/call'
    count integer DEFAULT 1 NOT NULL,
    PRIMARY KEY (venue_id, day, action)
);

-- The API signs in as this user
ALTER TABLE public.visit_log OWNER TO venuemanager_user;

COMMIT;

-- Undo:
-- DROP TABLE public.visit_log;
