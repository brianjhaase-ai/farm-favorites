import { createTimerStore, findTimes, formatClock } from '../timers';

describe('finding times in a step', () => {
  it('finds ranges and single times on real cards', () => {
    expect(findTimes('Bake at 425 for 5 min.')).toEqual([{ label: '5 min', seconds: 300 }]);
    expect(findTimes('Reduce oven temp to 375 and bake for 12-15 min or until a toothpick comes out clean.')).toEqual([{ label: '12 min', seconds: 720 }, { label: '15 min', seconds: 900 }]);
    expect(findTimes('Cook until it reaches 180 2-2.5 hrs.')).toEqual([{ label: '2 hr', seconds: 7200 }, { label: '2.5 hr', seconds: 9000 }]);
    expect(findTimes('Let cool for 5-10min')).toEqual([{ label: '5 min', seconds: 300 }, { label: '10 min', seconds: 600 }]);
    expect(findTimes('Bake 30-35 min. Cool.')[0]).toEqual({ label: '30 min', seconds: 1800 });
    expect(findTimes('Let sit 20 min before carving.')).toEqual([{ label: '20 min', seconds: 1200 }]);
    expect(findTimes('Cook 3-4 min until large bubbles break the surface')).toHaveLength(2);
    expect(findTimes('Simmer 30 seconds')).toEqual([{ label: '30 sec', seconds: 30 }]);
  });
  it('ignores things that are not times', () => {
    expect(findTimes('Pulse 10-15 times. Add evoo.')).toEqual([]);
    expect(findTimes('Heat to 325, place roasts fat side up')).toEqual([]);
    expect(findTimes('Cut in half, put 3 slits all the way through')).toEqual([]);
    expect(findTimes('1 (5-6lb) boneless pork butt')).toEqual([]);
  });
  it('formats a clock', () => {
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(59.2)).toBe('1:00');
  });
});

describe('timer store', () => {
  const make = () => {
    let now = 1_000_000;
    const scheduled: [string, number][] = [];
    const cancelled: string[] = [];
    const store = createTimerStore({
      now: () => now,
      schedule: async (label, sec) => { scheduled.push([label, sec]); return `n${scheduled.length}`; },
      cancel: async (id) => { cancelled.push(id); },
    });
    return { store, scheduled, cancelled, advance: (ms: number) => { now += ms; } };
  };
  it('starts, schedules the alarm, and finishes on time', async () => {
    const { store, scheduled, advance } = make();
    await store.start('Muffins: 12 min', 720);
    expect(scheduled).toEqual([['Muffins: 12 min', 720]]);
    expect(store.tick()).toEqual([]);
    advance(719_000);
    expect(store.tick()).toEqual([]);
    advance(1_000);
    const done = store.tick();
    expect(done).toHaveLength(1);
    expect(store.tick()).toEqual([]); // reported once
    expect(store.get()[0].finished).toBe(true);
  });
  it('adds time, replacing the alarm', async () => {
    const { store, scheduled, cancelled, advance } = make();
    const t = await store.start('Roast', 600);
    advance(300_000);
    await store.adjust(t.id, 60);
    expect(cancelled).toEqual(['n1']);
    expect(scheduled[1][1]).toBe(360); // 5 min left + 1 min
  });
  it('restarts a finished timer from now and can stop timers', async () => {
    const { store, advance } = make();
    const a = await store.start('A', 10);
    const b = await store.start('B', 20);
    advance(11_000);
    store.tick();
    await store.adjust(a.id, 120);
    expect(store.get().find((x) => x.id === a.id)?.finished).toBe(false);
    await store.stop(b.id);
    expect(store.get().map((x) => x.id)).toEqual([a.id]);
  });
  it('keeps working when the alarm cannot be scheduled', async () => {
    let now = 0;
    const store = createTimerStore({ now: () => now, schedule: async () => { throw new Error('no'); }, cancel: async () => {} });
    const t = await store.start('X', 5);
    expect(t.notifId).toBeNull();
    now += 6000;
    expect(store.tick()).toHaveLength(1);
  });
  it('tells subscribers when things change', async () => {
    const { store } = make();
    let calls = 0;
    const off = store.subscribe(() => { calls++; });
    await store.start('A', 5);
    expect(calls).toBeGreaterThan(0);
    off();
    const before = calls;
    await store.start('B', 5);
    expect(calls).toBe(before);
  });
});

describe('timer store under quick taps', () => {
  const slow = () => {
    const live = new Set<string>();
    let n = 0;
    const tick = () => new Promise((r) => setTimeout(r, 5));
    const store = createTimerStore({
      now: () => 1_000_000,
      schedule: async () => { await tick(); const id = `n${++n}`; live.add(id); return id; },
      cancel: async (id) => { await tick(); live.delete(id); },
    });
    return { store, live };
  };
  it('two quick "+1 min" taps leave exactly one alarm, set for the total', async () => {
    const { store, live } = slow();
    const t = await store.start('Bake', 600);
    await Promise.all([store.adjust(t.id, 60), store.adjust(t.id, 60)]);
    expect(live.size).toBe(1);
    expect(store.get()[0].endsAt).toBe(1_000_000 + 720_000);
  });
  it('stopping while the alarm is still being set leaves no alarm behind', async () => {
    const { store, live } = slow();
    const started = store.start('Soup', 300);
    await store.stop('t1');
    await started;
    expect(live.size).toBe(0);
    expect(store.get()).toEqual([]);
  });
  it('stopping a running timer cancels its alarm', async () => {
    const { store, live } = slow();
    const t = await store.start('Rolls', 300);
    expect(live.size).toBe(1);
    await store.stop(t.id);
    expect(live.size).toBe(0);
  });
});
