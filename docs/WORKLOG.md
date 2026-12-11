# Worklog

Dated notes on what was worked on, what changed, decisions, and reviews and their findings.

## 2026-12-10 (Boise) / 2026-12-11 UTC: Fermented food bubbles

**Asked for (Joshua):** three small bubbles under the six colors for fermented food servings each week (a drink of
kombucha, sauerkraut, kefir, miso and the like), with all six colors and the three bubbles fitting on one phone screen.

**Changes (branch `fermented-bubbles`):**
- Kid color screen (`#kid`): a row of three bubbles under the 2 x 3 color grid. Tap an empty one, pick a picture
  (kombucha, sauerkraut, kefir, miso, kimchi, pickles), and it fills with that food. Tap a full one twice to empty it.
  Filling one plays small teal fireworks; filling the third plays a bigger burst and the bubbles bounce.
- Fit: bubble size is `clamp(46px, 9.5dvh, 76px)`, and the color grid shrinks to the space left, so the screen still
  never scrolls. Worked out for 360x560 (grid rows about 87 px), 375x667 (about 119 px), 390x844 (about 174 px),
  and iPhone SE with Safari's bars showing (about 548 px tall, rows about 83 px).
- Database: new `fermented` table (one row per serving, with `day` and `week`), in `migrations/0002_fermented.sql`
  and `ensureSchema`. `GET /api/week` now returns `fermented` rows and `fermentedGoal: 3`. New
  `POST /api/fermented` (refuses a 4th in a week or an unknown food) and `DELETE /api/fermented/:id`.
- Weekly reset works like the rest of the app: rows are keyed by the Monday week, so a new week starts empty and
  past weeks keep theirs.

**Decisions:**
- Kept separate from the plant count and rainbow bar, as asked. Sauerkraut, kimchi and miso can still be added as
  plants through "What we ate" the way they could before.
- Pictures only on the kid screen (repo rule): emoji stand in for now. Joshua asked for OpenAI images; the request
  was refused because this workspace isn't allowed to reach api.openai.com, so nothing was generated or charged.
  The prompt is ready in `design/prompts/fermented.txt` (one 3 x 2 sheet); slice it into
  `public/img/ferment/<id>.webp` and set `img` in `FERMENTED` (`public/js/foods.js`).

**Checks:**
- `npm test` passes. The API was run locally through `src/worker.js` with a SQLite stand-in for D1: fill 3, a 4th is
  refused, an unknown food is refused, delete empties one.
- Not checked in a real browser: no browser could be run in this workspace, so the phone-size fit is worked out from
  the CSS, not seen on screen. Check `/#kid` on a phone in all three designs before merging.

**Merge (2026-12-11 UTC):** Joshua asked to push this to main. The Cloudflare preview build for the branch had failed
(log only in the Cloudflare dashboard, not read); production builds from `main` use `wrangler deploy`, which had been
passing. Merged PR #1 into `main`, which deploys to rainbow.cloudshipdigital.app.

## 2026-12-11 UTC: Deploy failed, handoff written

- The production Workers Build on `main` after merging PR #1 failed (build `1ad58dc6-...`), as the PR's preview build
  had (`ec96170f-...`). The live app still runs the Dec 1 version. The logs are only in the Cloudflare dashboard and
  weren't read; no fixes were pushed.
- Joshua asked for a handoff in the repo so Claude Code on his computer can finish. Added `docs/HANDOFF.md`: what's
  merged, what to check for the failed deploys (build log, the D1 `database_id` setting, wrangler version changes
  since Dec 1), the phone-size check still to do, and the OpenAI sticker step with its prompt.
- This commit goes straight to `main`, so it starts another production build, which will likely fail the same way.
