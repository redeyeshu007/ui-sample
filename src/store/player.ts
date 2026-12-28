/** One clock per playing item. Position is worked out from the time it started, so it survives page changes and refresh. */
export interface Clock { base: number; anchor: number; speed: number; paused: boolean; duration: number }

export const startClock = (duration: number, now: number): Clock => ({ base: 0, anchor: now, speed: 1, paused: false, duration });
export const positionAt = (c: Clock, now: number) => Math.min(c.duration, Math.max(0, c.paused ? c.base : c.base + (now - c.anchor) * c.speed));
export const setSpeed = (c: Clock, speed: number, now: number): Clock => ({ ...c, base: positionAt(c, now), anchor: now, speed });
export const setPaused = (c: Clock, paused: boolean, now: number): Clock => ({ ...c, base: positionAt(c, now), anchor: now, paused });
export const skipToEnd = (c: Clock, now: number): Clock => ({ ...c, base: c.duration, anchor: now });
export const isDone = (c: Clock, now: number) => positionAt(c, now) >= c.duration;

/** Exactly the events up to that moment. Events are stored in time order. */
export function eventsUpTo<T extends { at_ms: number }>(events: T[], ms: number): T[] {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((events[mid] as T).at_ms <= ms) lo = mid + 1;
    else hi = mid;
  }
  return events.slice(0, lo);
}
export const endOf = (events: { at_ms: number }[]) => events.at(-1)?.at_ms ?? 0;
