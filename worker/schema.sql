-- One row per UTC day, qq version, OS and install method.
-- n = update checks that day. qq checks at most once per install per day, so SUM(n) for a
--     day ~ daily active installs.
-- installs = first-ever checks on a machine (`; new` in the User-Agent): new installs, not
--     upgrades, which keep qq's update cache in the home directory.
CREATE TABLE IF NOT EXISTS daily (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  method TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  installs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, version, os, method)
);
