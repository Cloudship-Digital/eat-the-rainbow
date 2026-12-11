-- Fermented food servings (kombucha, sauerkraut, kefir, miso, kimchi, pickles): one row per serving,
-- up to three a week, shown as three bubbles under the kid color grid.
CREATE TABLE fermented (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  food TEXT NOT NULL,        -- id from FERMENTED in public/js/foods.js, e.g. "kombucha"
  day TEXT NOT NULL,         -- YYYY-MM-DD, Boise time
  week TEXT NOT NULL,        -- the Monday that starts the week, YYYY-MM-DD
  created_at TEXT NOT NULL
);
CREATE INDEX fermented_week ON fermented (week);
