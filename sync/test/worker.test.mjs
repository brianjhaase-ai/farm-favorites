// Tests for the shared box, run with `node --test sync/test`. The database is node:sqlite standing in for D1,
// with D1's limit of 100 bound values per query switched on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

class Stmt {
  constructor(d1, sql, params) { this.d1 = d1; this.sql = sql; this.params = params; }
  bind(...p) { return new Stmt(this.d1, this.sql, p); }
  exec(kind) {
    if (this.params.length > 100) throw new Error('D1_ERROR: too many SQL variables');
    const st = this.d1.db.prepare(this.sql);
    if (kind === 'first') return st.get(...this.params) ?? null;
    if (kind === 'all') return { results: st.all(...this.params) };
    return { meta: { changes: Number(st.run(...this.params).changes) } };
  }
  async first() { return this.exec('first'); }
  async all() { return this.exec('all'); }
  async run() { return this.exec('run'); }
}
class FakeD1 {
  constructor() { this.db = new DatabaseSync(':memory:'); }
  prepare(sql) { return new Stmt(this, sql, []); }
  async batch(stmts) {
    this.db.exec('BEGIN');
    try { const out = stmts.map((s) => s.exec('run')); this.db.exec('COMMIT'); return out; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
}

// A fresh box needs a fresh worker module (it remembers that its tables exist).
async function newBox() {
  const mod = await import(`../worker.js?${Math.random()}`);
  const env = { DB: new FakeD1() };
  const call = (path, body, { code = 'purplebarn', init = false, method = 'POST' } = {}) =>
    mod.default.fetch(new Request('https://box.test' + path, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { 'x-family-code': code, ...(init ? { 'x-family-init': '1' } : {}) } }), env).then(async (r) => ({ status: r.status, body: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text() }));
  await call('/sync', { since: 0, recipes: [] }, { init: true });
  return { env, call };
}
const rec = (id, at, extra = {}) => ({ id, json: JSON.stringify({ id, t: id, ...extra }), updatedAt: at, deleted: false });
const pull = async (call, since = 0) => {
  const all = []; let seq = since;
  for (let i = 0; i < 100; i++) { const r = (await call('/sync', { since: seq, recipes: [] })).body; all.push(...r.recipes); seq = r.seq; if (!r.more) break; }
  return { all, seq };
};

test('the code word is required and wrong ones are refused', async () => {
  const { call } = await newBox();
  assert.equal((await call('/sync', { since: 0, recipes: [] }, { code: 'nopenope' })).status, 401);
  assert.equal((await call('/sync', { since: 0, recipes: [] })).status, 200);
});

test('a new phone gets every recipe even when pushes were bigger than one page', async () => {
  const { call } = await newBox();
  for (const [from, n] of [[0, 150], [150, 100]]) {
    const rows = Array.from({ length: n }, (_, i) => rec(`r${from + i}`, 1000 + from + i));
    assert.equal((await call('/sync', { since: 0, recipes: rows })).status, 200);
  }
  const { all } = await pull(call);
  assert.equal(new Set(all.map((r) => r.id)).size, 250);
});

test('a push that lands between two reads is not skipped', async () => {
  const { call } = await newBox();
  await call('/sync', { since: 0, recipes: [rec('a', 1000)] });
  const first = (await call('/sync', { since: 0, recipes: [] })).body;
  await call('/sync', { since: 0, recipes: [rec('b', 2000)] });
  const next = await pull(call, first.seq);
  assert.deepEqual(next.all.map((r) => r.id), ['b']);
});

test('more than 100 photo names can be checked at once', async () => {
  const { call } = await newBox();
  const names = Array.from({ length: 300 }, (_, i) => `p${i}.jpg`);
  await call('/photo/p0.jpg', 'QUJD', { method: 'PUT' });
  const r = await call('/photos/missing', { names });
  assert.equal(r.status, 200);
  assert.equal(r.body.missing.length, 299);
  assert.equal((await call('/photo/p0.jpg', undefined, { method: 'GET' })).body, 'QUJD');
});

test('deleting keeps the last text, and a newer edit brings it back', async () => {
  const { call, env } = await newBox();
  await call('/sync', { since: 0, recipes: [rec('a', 1000, { title: 'Pie' })] });
  await call('/sync', { since: 0, recipes: [{ id: 'a', json: '{}', updatedAt: 2000, deleted: true }] });
  const row = env.DB.db.prepare("SELECT json, deleted FROM recipes WHERE id = 'a'").get();
  assert.equal(row.deleted, 1);
  assert.match(row.json, /Pie/);
  await call('/sync', { since: 0, recipes: [rec('a', 3000, { title: 'Pie 2' })] });
  assert.equal(env.DB.db.prepare("SELECT deleted FROM recipes WHERE id = 'a'").get().deleted, 0);
});

test('older edits lose and are reported; edit times from a fast clock are pulled back', async () => {
  const { call, env } = await newBox();
  await call('/sync', { since: 0, recipes: [rec('a', 5000)] });
  const r = (await call('/sync', { since: 0, recipes: [rec('a', 4000), rec('b', Date.now() + 365 * 24 * 3600 * 1000)] })).body;
  assert.deepEqual(r.stale, ['a']);
  assert.equal(r.accepted, 1);
  const b = env.DB.db.prepare("SELECT updated_at FROM recipes WHERE id = 'b'").get();
  assert.ok(b.updated_at < Date.now() + 10 * 60 * 1000);
});

test('too-big recipes are reported, not silently dropped', async () => {
  const { call } = await newBox();
  const r = (await call('/sync', { since: 0, recipes: [{ id: 'x', json: 'x'.repeat(400001), updatedAt: 1, deleted: false }] })).body;
  assert.deepEqual(r.rejected, [{ id: 'x', reason: 'too big' }]);
});

test('rows written by the old scheme (shared seq) are re-sequenced once', async () => {
  const mod = await import(`../worker.js?${Math.random()}`);
  const env = { DB: new FakeD1() };
  const d = env.DB.db;
  d.exec("CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL); CREATE TABLE recipes (id TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL); INSERT INTO meta VALUES ('seq','2'), ('code', '" + (await import('node:crypto')).createHash('sha256').update('purplebarn').digest('hex') + "')");
  for (let i = 0; i < 5; i++) d.prepare('INSERT INTO recipes VALUES (?, ?, 1, 0, 1)').run(`o${i}`, '{}');
  const call = (since) => mod.default.fetch(new Request('https://x.test/sync', { method: 'POST', body: JSON.stringify({ since, recipes: [] }), headers: { 'x-family-code': 'purplebarn' } }), env).then((r) => r.json());
  const first = await call(2); // a phone that had seen everything up to seq 2
  assert.equal(first.recipes.length, 5); // it now pulls them again, once
  const seqs = d.prepare('SELECT seq FROM recipes').all().map((r) => r.seq);
  assert.equal(new Set(seqs).size, 5);
  assert.ok(Math.min(...seqs) > 2);
  assert.equal((await call(first.seq)).recipes.length, 0);
});

test('the box has a stable id', async () => {
  const { call } = await newBox();
  const a = (await call('/sync', { since: 0, recipes: [] })).body.box;
  const b = (await call('/sync', { since: 0, recipes: [] })).body.box;
  assert.ok(a && a === b);
});

test('guessing the code is stopped after a few wrong tries', async () => {
  const { env } = await newBox();
  const mod = await import(`../worker.js?${Math.random()}`);
  const guess = (code) => mod.default.fetch(new Request('https://box.test/sync', { method: 'POST', body: '{}', headers: { 'x-family-code': code, 'cf-connecting-ip': '1.2.3.4' } }), env);
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await guess('wrongword' + i)).status;
  assert.equal(last, 429);
  // someone else, elsewhere, is not affected
  const ok = await mod.default.fetch(new Request('https://box.test/sync', { method: 'POST', body: '{}', headers: { 'x-family-code': 'purplebarn', 'cf-connecting-ip': '9.9.9.9' } }), env);
  assert.equal(ok.status, 200);
});

test('a new box needs a code of at least 8 characters, and only the create action may set it', async () => {
  const mod = await import(`../worker.js?${Math.random()}`);
  const env = { DB: new FakeD1() };
  const go = (code, init) => mod.default.fetch(new Request('https://box.test/sync', { method: 'POST', body: '{}', headers: { 'x-family-code': code, ...(init ? { 'x-family-init': '1' } : {}) } }), env).then((r) => r.status);
  assert.equal(await go('abcdefgh', false), 401); // joining an empty box does not claim it
  assert.equal(await go('short6', true), 401);
  assert.equal(await go('longenough', true), 200);
  assert.equal(await go('longenough', false), 200);
});

test('old unreferenced pictures are cleaned up, referenced ones kept', async () => {
  const { env, call } = await newBox();
  await call('/photo/keep.jpg', 'QUJD', { method: 'PUT' });
  await call('/photo/drop.jpg', 'QUJD', { method: 'PUT' });
  await call('/sync', { since: 0, recipes: [rec('a', 1000, { photos: ['keep.jpg'] })] });
  env.DB.db.exec('UPDATE photos SET at = 1');
  const real = Math.random; Math.random = () => 0;
  try { await call('/sync', { since: 0, recipes: [] }); } finally { Math.random = real; }
  assert.equal((await call('/photo/keep.jpg', undefined, { method: 'GET' })).status, 200);
  assert.equal((await call('/photo/drop.jpg', undefined, { method: 'GET' })).status, 404);
});

test('the box tells phones the oldest app version it likes', async () => {
  const { call } = await newBox();
  assert.match((await call('/sync', { since: 0, recipes: [] })).body.minApp, /^\d+\.\d+\.\d+$/);
});
