// Eat the Rainbow: one family's weekly plant count.
// Static files come from public/ (the ASSETS binding); /api/* is handled here with the D1 database (DB).
// Weeks run Monday to Sunday in Boise time and reset Sunday at 11:59 pm.

const TZ = "America/Boise";
const COLORS = ["red", "orange", "yellow", "green", "purple", "brown"];
const GOAL = 30;
// Fermented food servings: up to 3 a week, shown as three bubbles under the kid color grid.
// The ids match FERMENTED in public/js/foods.js.
const FERMENTED = ["kombucha", "sauerkraut", "kefir", "miso", "kimchi", "pickles"];
const FERMENTED_GOAL = 3;
const SURPRISE_UNICORN = "surprise-unicorn-2026-11-24";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      await ensureSchema(env);
      const res = await api(request, env, url);
      res.headers.set("Cache-Control", "no-store");
      res.headers.set("X-Robots-Tag", "noindex");
      return res;
    } catch (err) {
      if (err instanceof BadRequest) return json({ error: err.message }, 400);
      console.error("api error", err && err.message);
      return json({ error: "Something went wrong" }, 500);
    }
  },
};

class BadRequest extends Error {}

// The tables from migrations/, created if missing, so a fresh database works
// without running migrations by hand. Runs once per Worker instance.
let schemaReady = null;
function ensureSchema(env) {
  schemaReady ||= env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY AUTOINCREMENT, food TEXT NOT NULL, name TEXT NOT NULL,
      color TEXT NOT NULL, servings INTEGER NOT NULL DEFAULT 1, day TEXT NOT NULL, week TEXT NOT NULL, created_at TEXT NOT NULL)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS entries_week ON entries (week)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS entries_food ON entries (food)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS custom_foods (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS celebrations (week TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (week, kind))"),
    // migrations/0002_fermented.sql
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS fermented (id INTEGER PRIMARY KEY AUTOINCREMENT, food TEXT NOT NULL, day TEXT NOT NULL,
      week TEXT NOT NULL, created_at TEXT NOT NULL)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS fermented_week ON fermented (week)"),
  ]).catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

async function api(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/week" && method === "GET") {
    const start = url.searchParams.get("start") || weekStart(today());
    if (!isDate(start)) throw new BadRequest("Bad week");
    return json(await weekSummary(env, start));
  }

  if (path === "/api/entries" && method === "POST") {
    const body = await readJson(request);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length || items.length > 60) throw new BadRequest("Add 1 to 60 foods");
    const day = today();
    const week = weekStart(day);
    const now = new Date().toISOString();
    const before = await weekSummary(env, week);

    const clean = items.map(cleanItem);
    const ids = [...new Set(clean.map((i) => i.food))];
    const seen = new Set(
      (await env.DB.prepare(`SELECT DISTINCT food FROM entries WHERE food IN (${ids.map(() => "?").join(",")})`)
        .bind(...ids).all()).results.map((r) => r.food)
    );
    await env.DB.batch(clean.map((i) =>
      env.DB.prepare("INSERT INTO entries (food, name, color, servings, day, week, created_at) VALUES (?,?,?,?,?,?,?)")
        .bind(i.food, i.name, i.color, i.servings, day, week, now)
    ));

    const after = await weekSummary(env, week);
    const celebrate = {
      newPlants: ids.filter((id) => !seen.has(id)),
      thirty: false,
      rainbow: false,
    };
    // The big celebrations play once per week, the first time the week crosses the line.
    if (after.plants >= GOAL && !before.celebrated.includes("thirty")) celebrate.thirty = await markCelebrated(env, week, "thirty");
    // The cat on the unicorn plays the first time each day's rainbow is complete (all six colors today),
    // and the first time the week's is. markCelebrated only returns true once per key, so it never repeats.
    const todayColors = new Set(after.entries.filter((e) => e.day === day).map((e) => e.color));
    const dayDone = COLORS.every((c) => todayColors.has(c)) && await markCelebrated(env, day, "rainbow-day");
    const weekDone = COLORS.every((c) => after.colorPlants[c] > 0) && !before.celebrated.includes("rainbow") && await markCelebrated(env, week, "rainbow");
    // One surprise unicorn on the first food added after this was released (Joshua asked for it on Nov 24, 2026).
    const surprise = await markCelebrated(env, "once", SURPRISE_UNICORN);
    // Three rainbow days in a row (all six colors on each of 3 back-to-back days, inside one Mon–Sun week):
    // Coco rides the unicorn, once per week.
    const coco = threeInARow(after.entries) && await markCelebrated(env, week, "coco-streak");
    if (dayDone || weekDone || surprise || coco) {
      celebrate.rainbow = true;
      celebrate.coco = coco;
      celebrate.rainbowText = coco ? "3 rainbow days in a row! Coco rides the unicorn!"
        : weekDone ? "You ate the whole rainbow this week!"
        : dayDone ? "Today's rainbow is complete!" : "Here comes the rainbow unicorn!";
    }
    return json({ ...after, celebrate });
  }

  // Fermented foods: one row per serving, up to three a week. The week resets by itself on Monday.
  if (path === "/api/fermented" && method === "POST") {
    const body = await readJson(request);
    const food = String(body.food || "");
    if (!FERMENTED.includes(food)) throw new BadRequest("Pick a fermented food");
    const day = today();
    const week = weekStart(day);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM fermented WHERE week = ?").bind(week).first();
    if (n >= FERMENTED_GOAL) throw new BadRequest("All three fermented bubbles are full this week");
    await env.DB.prepare("INSERT INTO fermented (food, day, week, created_at) VALUES (?,?,?,?)")
      .bind(food, day, week, new Date().toISOString()).run();
    return json(await weekSummary(env, week));
  }

  const delF = path.match(/^\/api\/fermented\/(\d+)$/);
  if (delF && method === "DELETE") {
    await env.DB.prepare("DELETE FROM fermented WHERE id = ?").bind(Number(delF[1])).run();
    return json(await weekSummary(env, weekStart(today())));
  }

  const del = path.match(/^\/api\/entries\/(\d+)$/);
  if (del && method === "DELETE") {
    await env.DB.prepare("DELETE FROM entries WHERE id = ?").bind(Number(del[1])).run();
    return json({ ok: true });
  }

  if (path === "/api/foods" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, name, color FROM custom_foods ORDER BY name").all();
    return json({ foods: results });
  }

  if (path === "/api/foods" && method === "POST") {
    const f = cleanItem(await readJson(request));
    await env.DB.prepare("INSERT INTO custom_foods (id, name, color) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, color = excluded.color")
      .bind(f.food, f.name, f.color).run();
    return json({ id: f.food, name: f.name, color: f.color });
  }

  return json({ error: "Not found" }, 404);
}

// True when 3 back-to-back days in these entries (one week) each have all six colors.
export function threeInARow(entries) {
  const colorsByDay = new Map();
  for (const e of entries) {
    if (!colorsByDay.has(e.day)) colorsByDay.set(e.day, new Set());
    colorsByDay.get(e.day).add(e.color);
  }
  const full = new Set([...colorsByDay].filter(([, s]) => COLORS.every((c) => s.has(c))).map(([d]) => d));
  return [...full].some((d) => full.has(addDays(d, 1)) && full.has(addDays(d, 2)));
}

async function markCelebrated(env, week, kind) {
  const r = await env.DB.prepare("INSERT OR IGNORE INTO celebrations (week, kind) VALUES (?, ?)").bind(week, kind).run();
  return r.meta.changes > 0;
}

async function weekSummary(env, start) {
  const end = addDays(start, 6);
  const [entries, celebrated, first, fermented] = await env.DB.batch([
    env.DB.prepare("SELECT id, food, name, color, servings, day, created_at FROM entries WHERE week = ? ORDER BY id").bind(start),
    env.DB.prepare("SELECT kind FROM celebrations WHERE week = ?").bind(start),
    env.DB.prepare("SELECT MIN(week) AS first FROM entries"),
    env.DB.prepare("SELECT id, food, day FROM fermented WHERE week = ? ORDER BY id").bind(start),
  ]);
  const rows = entries.results;
  const servings = Object.fromEntries(COLORS.map((c) => [c, 0]));
  const plantsByColor = Object.fromEntries(COLORS.map((c) => [c, new Set()]));
  const foods = new Set();
  for (const e of rows) {
    servings[e.color] += e.servings;
    plantsByColor[e.color].add(e.food);
    foods.add(e.food);
  }
  return {
    start, end,
    current: weekStart(today()),
    first: first.results[0].first || weekStart(today()),
    today: today(),
    plants: foods.size,
    goal: GOAL,
    servings,
    colorPlants: Object.fromEntries(COLORS.map((c) => [c, plantsByColor[c].size])),
    entries: rows,
    celebrated: celebrated.results.map((r) => r.kind),
    fermented: fermented.results,
    fermentedGoal: FERMENTED_GOAL,
  };
}

function cleanItem(i) {
  const name = String(i.name || "").trim().replace(/\s+/g, " ").slice(0, 60);
  const food = String(i.food || slug(name)).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 60);
  const color = String(i.color || "");
  const servings = Math.min(9, Math.max(1, parseInt(i.servings, 10) || 1));
  if (!name || !food) throw new BadRequest("Food needs a name");
  if (!COLORS.includes(color)) throw new BadRequest("Pick a color");
  return { food, name, color, servings };
}

const slug = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function readJson(request) {
  try { return await request.json(); } catch { throw new BadRequest("Send JSON"); }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

// ---- dates (Boise time) ----
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function weekStart(day) {
  const d = new Date(day + "T12:00:00Z");
  const back = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -back);
}
function addDays(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
