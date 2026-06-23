import { describe, expect, it } from "vitest";
import { createSettingsUpdater } from "../../src/sdk/AnalyzerPlugin";

type Settings = { a: number; b: number };

describe("createSettingsUpdater", () => {
  it("shallow-merges a partial patch over the previous settings", () => {
    let state: Settings = { a: 1, b: 2 };
    const update = createSettingsUpdater<Settings>((updater) => {
      state = updater(state);
    });

    update({ a: 5 });

    expect(state).toEqual({ a: 5, b: 2 });
  });

  it("preserves unrelated keys and composes successive patches", () => {
    let state: Settings = { a: 1, b: 2 };
    const update = createSettingsUpdater<Settings>((updater) => {
      state = updater(state);
    });

    update({ a: 5 });
    update({ b: 9 });

    expect(state).toEqual({ a: 5, b: 9 });
  });

  it("does not mutate the previous settings object", () => {
    const original: Settings = { a: 1, b: 2 };
    let state: Settings = original;
    const update = createSettingsUpdater<Settings>((updater) => {
      state = updater(state);
    });

    update({ a: 5 });

    expect(original).toEqual({ a: 1, b: 2 });
    expect(state).not.toBe(original);
  });
});
