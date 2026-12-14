// Family Favorites shared recipe box. One Cloudflare Worker plus one D1 database.
// No accounts: the family shares one code word. The first phone to connect sets it; everyone else must send the same one.
// Recipes are last-edit-wins per recipe. Deleted recipes stay as "deleted" markers so they do not come back.

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-family-code, x-family-init',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS recipes_seq ON recipes (seq)',
  'CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS photos (name TEXT PRIMARY KEY, data TEXT NOT NULL)',
  "INSERT OR IGNORE INTO meta (k, v) VALUES ('seq', '0')",
];

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => a.length === b.length && [...a].reduce((x, c, i) => x | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

async function authorize(request, db) {
  const code = (request.headers.get('x-family-code') || '').trim();
  if (code.length < 6) return 'The family code must be at least 6 characters.';
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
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
        const incoming = Array.isArray(body.recipes) ? body.recipes.slice(0, 200) : [];
        const stmts = [db.prepare("UPDATE meta SET v = CAST(v AS INTEGER) + 1 WHERE k = 'seq'")];
        for (const r of incoming) {
          if (!r || typeof r.id !== 'string' || typeof r.json !== 'string' || r.json.length > 400000) continue;
          stmts.push(
            db.prepare(
              `INSERT INTO recipes (id, json, updated_at, deleted, seq) VALUES (?, ?, ?, ?, (SELECT CAST(v AS INTEGER) FROM meta WHERE k = 'seq'))
               ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at, deleted = excluded.deleted, seq = excluded.seq
               WHERE excluded.updated_at > recipes.updated_at`,
            ).bind(r.id, r.json, Number(r.updatedAt) || 0, r.deleted ? 1 : 0),
          );
        }
        const me = body.member;
        if (me && typeof me.id === 'string' && typeof me.name === 'string' && me.id.length <= 60 && me.name.trim() && me.name.length <= 40) {
          stmts.push(db.prepare('INSERT INTO members (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name').bind(me.id, me.name.trim()));
        }
        await db.batch(stmts);
        const members = (await db.prepare('SELECT id, name FROM members ORDER BY name LIMIT 100').all()).results;
        const rows = await db.prepare('SELECT id, json, updated_at AS updatedAt, deleted, seq FROM recipes WHERE seq > ? ORDER BY seq LIMIT 200').bind(since).all();
        const list = rows.results;
        const seqNow = Number((await db.prepare("SELECT v FROM meta WHERE k = 'seq'").first()).v);
        const last = list.length ? list[list.length - 1].seq : seqNow;
        const more = list.length === 200;
        return json({ recipes: list.map((r) => ({ id: r.id, json: r.json, updatedAt: r.updatedAt, deleted: !!r.deleted })), seq: more ? last : seqNow, more, members, total: Number((await db.prepare('SELECT COUNT(*) AS n FROM recipes WHERE deleted = 0').first()).n) });
      }

      if (url.pathname === '/photos/missing' && request.method === 'POST') {
        const body = await request.json();
        const names = (Array.isArray(body.names) ? body.names : []).filter((n) => typeof n === 'string' && /^[\w.-]{1,80}$/.test(n)).slice(0, 200);
        const have = new Set();
        if (names.length) {
          const r = await db.prepare(`SELECT name FROM photos WHERE name IN (${names.map(() => '?').join(',')})`).bind(...names).all();
          for (const x of r.results) have.add(x.name);
        }
        return json({ missing: names.filter((n) => !have.has(n)) });
      }

      const m = url.pathname.match(/^\/photo\/([\w.-]{1,80})$/);
      if (m && request.method === 'PUT') {
        const text = await request.text(); // base64 of the picture
        if (text.length > 2_000_000) return json({ error: 'Photo too big.' }, 413);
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
      return json({ error: 'The shared box had a problem. Try again in a minute.' }, 500);
    }
  },
};
