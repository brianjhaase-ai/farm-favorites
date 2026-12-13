import { parseScanReply, readRecipe } from '../scan';

const reply = '```json\n{"title":"Chili","servings":6,"ingredients":["1. 2 lb beef","# Spices","1 tbsp cumin"],"steps":["- Brown beef","Simmer"],"category":"Soups"}\n```';

test('parses a fenced reply, fixes numbers and markers, keeps headings', () => {
  const d = parseScanReply(reply);
  expect(d.title).toBe('Chili');
  expect(d.servings).toBe('6');
  expect(d.ingredients).toEqual(['2 lb beef', '# Spices', '1 tbsp cumin']);
  expect(d.steps).toEqual(['Brown beef', 'Simmer']);
  expect(d.notes).toBe('');
});

test('rejects replies with no JSON or bad JSON', () => {
  expect(() => parseScanReply('sorry')).toThrow(/recipe/);
  expect(() => parseScanReply('{oops}')).toThrow(/garbled/);
});

test('readRecipe sends the image and maps errors', async () => {
  let sent: any;
  const ok = (async (_u: any, init: any) => {
    sent = JSON.parse(init.body);
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: reply }] }) };
  }) as any;
  const d = await readRecipe('k', { kind: 'image', base64: 'AAAA', mediaType: 'image/jpeg' }, ok);
  expect(d.title).toBe('Chili');
  expect(sent.messages[0].content[0].source.data).toBe('AAAA');
  const bad = (async () => ({ ok: false, status: 401, json: async () => ({}) })) as any;
  await expect(readRecipe('k', { kind: 'text', text: 'x' }, bad)).rejects.toThrow(/rejected/);
});

test('readRecipe reports truncated replies', async () => {
  const cut = (async () => ({ ok: true, status: 200, json: async () => ({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"title":"x' }] }) })) as any;
  await expect(readRecipe('k', { kind: 'text', text: 'x' }, cut)).rejects.toThrow(/too long/);
});

test('parseScanReply reads variations', () => {
  const d = parseScanReply('{"title":"Cake","variations":[{"title":"Chocolate","lines":["- add cocoa","Half: split"]}]}');
  expect(d.variations).toEqual([{ title: 'Chocolate', lines: ['add cocoa', 'Half: split'] }]);
});
