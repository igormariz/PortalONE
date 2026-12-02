-- PortalONE foundation migration.
--
-- btree_gist enables GiST support for equality columns, which is required by
-- future exclusion constraints such as:
--   EXCLUDE USING GIST (equipment_id WITH =, period WITH &&)
-- where period is a native tstzrange. Keep reservation conflict protection in
-- the database instead of reimplementing it in application code.
CREATE EXTENSION IF NOT EXISTS btree_gist;
