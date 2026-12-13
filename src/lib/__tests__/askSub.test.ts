import { askSubstitute, subPrompt } from '../askSub';

const q = { ingredient: '1c. buttermilk', recipeTitle: 'Muffins', otherIngredients: ['2 eggs'], wish: 'dairy free' };
const ok = (body: unknown, status = 200) => (async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch;

describe('ask for a substitute', () => {
  it('puts the ingredient and the wish in the prompt', () => {
    const p = subPrompt(q);
    expect(p).toContain('1c. buttermilk');
    expect(p).toContain('dairy free');
    expect(p).toContain('Muffins');
  });
  it('returns the text and sends the key and model', async () => {
    let seen: { headers: Record<string, string>; body: string } | undefined;
    const f = (async (_u: string, init: { headers: Record<string, string>; body: string }) => { seen = init; return { ok: true, status: 200, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '- 1 cup oat milk + 1 Tbsp lemon juice' }] }) }; }) as unknown as typeof fetch;
    expect(await askSubstitute('sk-ant-x', q, f)).toBe('- 1 cup oat milk + 1 Tbsp lemon juice');
    expect(seen?.headers['x-api-key']).toBe('sk-ant-x');
    expect(JSON.parse(seen!.body).model).toBe('claude-sonnet-5-5');
  });
  it('explains failures in plain words', async () => {
    await expect(askSubstitute('k', q, ok({}, 401))).rejects.toThrow(/key was rejected/);
    await expect(askSubstitute('k', q, ok({}, 429))).rejects.toThrow(/Too many/);
    await expect(askSubstitute('k', q, ok({}, 500))).rejects.toThrow(/failed \(500\)/);
    await expect(askSubstitute('k', q, ok({ stop_reason: 'refusal', content: [] }))).rejects.toThrow(/reword/);
    await expect(askSubstitute('k', q, ok({ stop_reason: 'end_turn', content: [] }))).rejects.toThrow(/No answer/);
  });
});
