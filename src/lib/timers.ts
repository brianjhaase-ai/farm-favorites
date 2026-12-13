/** Finding cooking times in a step, and a tiny timer store that works the same on a phone and in tests. */

export type FoundTime = { label: string; seconds: number };

const UNIT_SECONDS: Record<string, number> = { h: 3600, m: 60, s: 1 };
const TIME_RE = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b\.?/gi;

/** "Bake 12-15 min" gives the low and the high end, so the cook can pick; "5 min" gives one. */
export function findTimes(step: string): FoundTime[] {
  const out: FoundTime[] = [];
  for (const m of step.matchAll(TIME_RE)) {
    const unit = UNIT_SECONDS[m[3][0].toLowerCase()];
    const lo = Number(m[1]);
    const hi = m[2] ? Number(m[2]) : null;
    const word = m[3].toLowerCase().startsWith('h') ? 'hr' : m[3].toLowerCase().startsWith('m') ? 'min' : 'sec';
    for (const n of hi !== null && hi > lo ? [lo, hi] : [lo]) {
      const seconds = Math.round(n * unit);
      if (seconds <= 0 || seconds > 48 * 3600) continue;
      const label = `${n} ${word}`;
      if (!out.some((o) => o.seconds === seconds)) out.push({ label, seconds });
    }
  }
  return out;
}

/** 75 -> "1:15", 3725 -> "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

export type Timer = { id: string; label: string; endsAt: number; notifId: string | null; finished: boolean };
export type TimerDeps = {
  now: () => number;
  /** Ask the phone to ring at the end, even if the app is closed. Returns an id, or null if it could not. */
  schedule: (label: string, seconds: number) => Promise<string | null>;
  cancel: (id: string) => Promise<void>;
};

export function createTimerStore(deps: TimerDeps) {
  let timers: Timer[] = [];
  let n = 0;
  const listeners = new Set<() => void>();
  const emit = () => { timers = [...timers]; listeners.forEach((l) => l()); };

  return {
    get: () => timers,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    async start(label: string, seconds: number): Promise<Timer> {
      const t: Timer = { id: `t${++n}`, label, endsAt: deps.now() + seconds * 1000, notifId: null, finished: false };
      timers = [...timers, t];
      emit();
      t.notifId = await deps.schedule(label, seconds).catch(() => null);
      return t;
    },
    /** Add (or take away) time. A finished timer restarts from now. */
    async adjust(id: string, deltaSeconds: number) {
      const t = timers.find((x) => x.id === id);
      if (!t) return;
      if (t.notifId) await deps.cancel(t.notifId).catch(() => {});
      const base = t.finished ? deps.now() : t.endsAt;
      t.endsAt = Math.max(deps.now() + 1000, base + deltaSeconds * 1000);
      t.finished = false;
      t.notifId = await deps.schedule(t.label, Math.ceil((t.endsAt - deps.now()) / 1000)).catch(() => null);
      emit();
    },
    async stop(id: string) {
      const t = timers.find((x) => x.id === id);
      timers = timers.filter((x) => x.id !== id);
      if (t?.notifId) await deps.cancel(t.notifId).catch(() => {});
      emit();
    },
    /** Called once a second: marks timers whose time is up. Returns the ones that just finished. */
    tick(): Timer[] {
      const now = deps.now();
      const just = timers.filter((t) => !t.finished && t.endsAt <= now);
      if (just.length) { just.forEach((t) => { t.finished = true; }); emit(); }
      return just;
    },
  };
}
