# Handoff: fermented food bubbles (Dec 11, 2026)

For a Claude Code session on Joshua's computer to finish this work. Read `CLAUDE.md` and `docs/WORKLOG.md` first.

## Where things stand

- **Merged:** PR #1, "Fermented food bubbles under the six colors", squash-merged into `main` as `83ad06e`.
  - Kid color screen (`#kid` in `public/index.html`): three bubbles under the 2 x 3 color grid, one per fermented
    serving this week (kombucha, sauerkraut, kefir, miso, kimchi, pickles). Tap an empty bubble, pick a picture,
    it fills. Tap a full one twice to empty it. Kept apart from the plant count and rainbow bar.
  - Weekly reset: rows in the new `fermented` table are keyed by the Monday `week`, so a new week starts empty and
    past weeks keep theirs. Up to 3 a week; the API refuses a 4th.
  - Code: `renderFerment`, `pickFermented`, `fermentTap` in `public/js/app.js`; `FERMENTED` in
    `public/js/foods.js`; `.ferment` / `.fbubble` styles in `public/css/app.css`; `POST /api/fermented`,
    `DELETE /api/fermented/:id` and the `fermented` field of `GET /api/week` in `src/worker.js`; table in
    `migrations/0002_fermented.sql` and `ensureSchema`.
- **Not live:** the Cloudflare deploys failed, so https://rainbow.cloudshipdigital.app still runs the Dec 1 version.

## 1. Fix the failed Cloudflare deploys (do this first)

Both Workers Builds runs failed: the preview build on the PR branch (build `ec96170f-...`) and the production build on
`main` after the merge (build `1ad58dc6-...`). The last good production build was on Dec 1 (commit `2de01a8`).
The logs are only in the Cloudflare dashboard (Workers > eat-the-rainbow > Deployments / Builds), so they weren't read.

What to check:
1. **Read the build log** for the failed `main` build. The error line decides the rest.
2. **Reproduce locally:** `npm install`, then `npx wrangler deploy --dry-run --outdir /tmp/etr` (bundles without
   deploying). If that fails, the error is in the code or config; if it passes, it's the build environment.
3. **The D1 setting:** `wrangler.jsonc` has no `database_id`; it relies on `wrangler deploy` creating and linking the
   database. Preview builds use `wrangler versions upload`, which may not do that, which was the first guess for the
   preview failure. If the log points at the D1 binding, adding the real `database_id` (from the Cloudflare dashboard
   or `npx wrangler d1 list`) to `wrangler.jsonc` is the usual fix. `CLAUDE.md` says to ask Joshua before changing
   `wrangler.jsonc` or the binding.
4. **Build tool changes since Dec 1:** `package.json` has `"wrangler": "^4"` and there's a `package-lock.json`. Check
   which wrangler version the failed build used versus the Dec 1 build (shown at the top of each log). A newer
   wrangler can change how auto-created resources or migrations are handled.
5. The new migration (`migrations/0002_fermented.sql`) isn't applied by the build; the Worker creates the table on
   first use through `ensureSchema`. It shouldn't affect the build, but rule it out if the log mentions migrations.

Each push to `main` (including the commit that added this file) starts another production build, which will likely
fail the same way until the cause is fixed.

## 2. Check the phone-size fit

Not yet seen in a browser. Run `npm run dev`, open `http://localhost:8787/#kid`, and check at **375x667** and
**390x844** (also 360x560 and a tablet), in all three designs (`?design=bubble`, `?design=chart`, `?design=galaxy`):
- The six colors and the three bubbles show together with no scrolling, the bubbles above the tray.
- Tap a bubble: the picture sheet opens; picking one fills the bubble with small fireworks; the third adds a bigger burst.
- Tap a full bubble once: a red ✕ shows and it wiggles; tap again: it empties. Tapping elsewhere cancels.
The bubble size is `--fb: clamp(46px, 9.5dvh, 76px)` on `.ferment`; the color grid takes the rest.

## 3. Make the fermented food stickers (OpenAI image step)

Joshua asked for real pictures instead of emoji. The cloud workspace couldn't reach the OpenAI API, so nothing was
generated or charged. A local setup with an `OPENAI_API_KEY` in the environment can do it:
1. `python3 design/gen_image.py design/art-raw/fermented.png 1536x1024 design/prompts/fermented.txt`
   (one 3 x 2 sheet: kombucha, sauerkraut, kefir, miso, kimchi, pickles, in that order). Look at it before going on.
2. Cut it into `public/img/ferment/<id>.webp` (256 x 256, transparent). `design/slice.py` shows how the food sheets
   were cut; add a `fermented` entry or adapt it.
3. Set `img: "img/ferment/<id>.webp"` for each item in `FERMENTED` in `public/js/foods.js`.
Don't change the ids: they are stored in the `fermented` table.

## 4. Then

- Add a dated entry to `docs/WORKLOG.md` for whatever you change or find (Joshua's standing rule).
- Open a PR for review; merging to `main` deploys.
