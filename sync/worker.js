// Family Favorites shared recipe box. One Cloudflare Worker plus one D1 database.
// No accounts: the family shares one code word. The first phone to connect sets it; everyone else must send the same one.
// Recipes are last-edit-wins per recipe. Deleted recipes stay as "deleted" markers (with their last text kept) so they do not come back.

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-family-code, x-family-init',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });

const PAGE = 200;
const MAX_RECIPE_CHARS = 400000;
const MAX_PHOTO_CHARS = 2_000_000;
const CLOCK_SLACK_MS = 5 * 60 * 1000; // a phone's clock may run this far ahead of the box before its edit time is pulled back

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS recipes_seq ON recipes (seq)',
  'CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS photos (name TEXT PRIMARY KEY, data TEXT NOT NULL)',
  "INSERT OR IGNORE INTO meta (k, v) VALUES ('seq', '0')",
  "INSERT OR IGNORE INTO meta (k, v) VALUES ('box', lower(hex(randomblob(12))))",
];

// Set up the tables once per running copy of the worker, not on every request.
let schemaReady = null;
function ensureSchema(db) {
  schemaReady ??= (async () => {
    await db.batch(SCHEMA.map((s) => db.prepare(s)));
    // One-time repair: older versions gave every row of one push the same seq, which let a new phone skip rows.
    // Give every row its own seq, above everything a phone has seen, so each phone pulls once more (copies it already has are ignored).
    const done = await db.prepare("SELECT v FROM meta WHERE k = 'reseq_v1'").first();
    if (!done) {
      await db.batch([
        db.prepare("UPDATE recipes SET seq = (SELECT CAST(v AS INTEGER) FROM meta WHERE k = 'seq') + rowid"),
        db.prepare("UPDATE meta SET v = CAST(COALESCE((SELECT MAX(seq) FROM recipes), (SELECT CAST(v AS INTEGER) FROM meta WHERE k = 'seq')) AS TEXT) WHERE k = 'seq'"),
        db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('reseq_v1', '1')"),
      ]);
    }
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => a.length === b.length && [...a].reduce((x, c, i) => x | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

async function authorize(request, db) {
  const code = (request.headers.get('x-family-code') || '').trim();
  if (code.length < 6) return 'The family code must be at least 6 characters.';
  await ensureSchema(db);
  const hash = await sha256(code);
  const row = await db.prepare("SELECT v FROM meta WHERE k = 'code'").first();
  if (!row) {
    if (request.headers.get('x-family-init') !== '1') return 'This shared box has no family code yet. Set it up from the first phone.';
    await db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('code', ?)").bind(hash).run();
    const again = await db.prepare("SELECT v FROM meta WHERE k = 'code'").first();
    return again && same(again.v, hash) ? null : 'Wrong family code.';
  }
  return same(row.v, hash) ? null : 'Wrong family code.';
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/') return new Response('Family Favorites shared box is running.', { headers: CORS });
    const db = env.DB;
    try {
      const bad = await authorize(request, db);
      if (bad) return json({ error: bad }, 401);

      if (url.pathname === '/sync' && request.method === 'POST') {
        const body = await request.json();
        const since = Number(body.since) || 0;
        const incoming = Array.isArray(body.recipes) ? body.recipes.slice(0, PAGE) : [];
        const now = Date.now();
        const stmts = [];
        const sent = []; // ids, in the same order as their upsert statements
        const rejected = [];
        for (const r of incoming) {
          if (!r || typeof r.id !== 'string' || typeof r.json !== 'string') continue;
          if (r.json.length > MAX_RECIPE_CHARS) { rejected.push({ id: r.id, reason: 'too big' }); continue; }
          const at = Math.min(Number(r.updatedAt) || 0, now + CLOCK_SLACK_MS);
          // Each row gets its own seq, so a page of 200 can never cut a group of rows in half.
          stmts.push(db.prepare("UPDATE meta SET v = CAST(v AS INTEGER) + 1 WHERE k = 'seq'"));
          stmts.push(
            db.prepare(
              `INSERT INTO recipes (id, json, updated_at, deleted, seq) VALUES (?, ?, ?, ?, (SELECT CAST(v AS INTEGER) FROM meta WHERE k = 'seq'))
               ON CONFLICT(id) DO UPDATE SET
                 json = CASE WHEN excluded.deleted = 1 THEN recipes.json ELSE excluded.json END,
                 updated_at = excluded.updated_at, deleted = excluded.deleted, seq = excluded.seq
               WHERE excluded.updated_at > recipes.updated_at`,
            ).bind(r.id, r.json, at, r.deleted ? 1 : 0),
          );
          sent.push(r.id);
        }
        const me = body.member;
        if (me && typeof me.id === 'string' && typeof me.name === 'string' && me.id.length <= 60 && me.name.trim() && me.name.length <= 40) {
          stmts.push(db.prepare('INSERT INTO members (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name').bind(me.id, me.name.trim()));
        }
        const results = stmts.length ? await db.batch(stmts) : [];
        let accepted = 0;
        const stale = [];
        sent.forEach((id, i) => {
          const changed = results[i * 2 + 1]?.meta?.changes ?? 0;
          if (changed > 0) accepted++; else stale.push(id); // the box already had a newer copy
        });
        const rows = await db.prepare('SELECT id, json, updated_at AS updatedAt, deleted, seq FROM recipes WHERE seq > ? ORDER BY seq LIMIT ?').bind(since, PAGE).all();
        const list = rows.results;
        const more = list.length === PAGE;
        const out = {
          recipes: list.map((r) => ({ id: r.id, json: r.json, updatedAt: r.updatedAt, deleted: !!r.deleted })),
          // The cursor is the last row actually returned, never a counter read later, so a push that lands in between is not skipped.
          seq: list.length ? list[list.length - 1].seq : since,
          more,
          members: (await db.prepare('SELECT id, name FROM members ORDER BY name LIMIT 100').all()).results,
          box: (await db.prepare("SELECT v FROM meta WHERE k = 'box'").first()).v,
          accepted,
          stale,
          rejected,
        };
        if (!more) out.total = Number((await db.prepare('SELECT COUNT(*) AS n FROM recipes WHERE deleted = 0').first()).n);
        return json(out);
      }

      if (url.pathname === '/photos/missing' && request.method === 'POST') {
        const body = await request.json();
        const names = (Array.isArray(body.names) ? body.names : []).filter((n) => typeof n === 'string' && /^[\w.-]{1,80}$/.test(n)).slice(0, 5000);
        const have = new Set();
        if (names.length) {
          // One JSON parameter, so the number of names never runs into D1's limit on bound values.
          const r = await db.prepare('SELECT name FROM photos WHERE name IN (SELECT value FROM json_each(?))').bind(JSON.stringify(names)).all();
          for (const x of r.results) have.add(x.name);
        }
        return json({ missing: names.filter((n) => !have.has(n)) });
      }

      const m = url.pathname.match(/^\/photo\/([\w.-]{1,80})$/);
      if (m && request.method === 'PUT') {
        const text = await request.text(); // base64 of the picture
        if (text.length > MAX_PHOTO_CHARS) return json({ error: 'Photo too big.' }, 413);
        await db.prepare('INSERT OR IGNORE INTO photos (name, data) VALUES (?, ?)').bind(m[1], text).run();
        return json({ ok: true });
      }
      if (m && request.method === 'GET') {
        const row = await db.prepare('SELECT data FROM photos WHERE name = ?').bind(m[1]).first();
        if (!row) return json({ error: 'No such photo.' }, 404);
        return new Response(row.data, { headers: { 'content-type': 'text/plain', ...CORS } });
      }
      return json({ error: 'Not found.' }, 404);
    } catch (e) {
      console.error('shared box error', url.pathname, e instanceof Error ? e.message : String(e));
      return json({ error: 'The shared box had a problem. Try again in a minute.' }, 500);
    }
  },
};
