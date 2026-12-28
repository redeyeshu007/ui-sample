import { describe, expect, it } from "vitest";
import runJson from "../../src/data/runs/RUN-006.json";
import { endOf, eventsUpTo, isDone, positionAt, setPaused, setSpeed, skipToEnd, startClock } from "../../src/store/player";

const events = runJson.events;
const end = endOf(events);

describe("player", () => {
  it("shows exactly the events up to each moment", () => {
    for (let ms = 0; ms <= end + 500; ms += 137) expect(eventsUpTo(events, ms)).toEqual(events.filter((e) => e.at_ms <= ms));
    for (const e of events) expect(eventsUpTo(events, e.at_ms).at(-1)!.at_ms).toBe(e.at_ms);
  });
  it("never goes past the end", () => expect(positionAt(startClock(end, 0), 1e9)).toBe(end));
  it("pauses and resumes without losing or repeating", () => {
    let c = startClock(end, 1000);
    c = setPaused(c, true, 6000);
    expect(positionAt(c, 60_000)).toBe(5000);
    c = setPaused(c, false, 60_000);
    expect(positionAt(c, 61_000)).toBe(6000);
  });
  it("keeps its place when the speed changes", () => {
    const c = setSpeed(startClock(end, 0), 4, 10_000);
    expect(positionAt(c, 10_000)).toBe(10_000);
    expect(positionAt(c, 11_000)).toBe(14_000);
  });
  it("skips to the result", () => expect(isDone(skipToEnd(startClock(end, 0), 1), 1)).toBe(true));
  it("survives a refresh", () => {
    const c = setSpeed(startClock(end, 0), 2, 3000);
    const restored = JSON.parse(JSON.stringify(c));
    expect(eventsUpTo(events, positionAt(restored, 9000))).toEqual(eventsUpTo(events, positionAt(c, 9000)));
  });
});
