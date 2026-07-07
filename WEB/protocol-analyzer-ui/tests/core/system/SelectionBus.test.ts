import { describe, expect, it, vi } from "vitest";
import { SelectionBus } from "../../../src/core/system/SelectionBus";

describe("SelectionBus", () => {
  it("starts with an empty selection", () => {
    expect(new SelectionBus().selected).toEqual([]);
  });

  it("stores the selected index list", () => {
    const bus = new SelectionBus();
    bus.select([3, 4, 5]);
    expect(bus.selected).toEqual([3, 4, 5]);
  });

  it("notifies subscribers with the new selection", () => {
    const bus = new SelectionBus();
    const listener = vi.fn();
    bus.onChanged.subscribe(listener);

    bus.select([7]);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith([7]);
  });

  it("clear() resets to an empty selection and notifies", () => {
    const bus = new SelectionBus();
    const listener = vi.fn();
    bus.select([1, 2]);
    bus.onChanged.subscribe(listener);

    bus.clear();

    expect(bus.selected).toEqual([]);
    expect(listener).toHaveBeenCalledWith([]);
  });

  it("stops notifying after unsubscribe", () => {
    const bus = new SelectionBus();
    const listener = vi.fn();
    const unsubscribe = bus.onChanged.subscribe(listener);

    unsubscribe();
    bus.select([9]);

    expect(listener).not.toHaveBeenCalled();
  });
});
