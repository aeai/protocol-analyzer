import { describe, expect, it } from "vitest";
import { TriggerEngine } from "../../../src/core/system/TriggerEngine";
import { TimeSeries } from "../../../src/sdk/AnalyzerPacket";
import { Signal } from "../../../src/sdk/Signal";
import { MatchingFilterModel } from "../../../src/sdk/filter";

class NeverMatchFilter implements MatchingFilterModel<TimeSeries> {
  filterTerms = [];
  currentFilter = "";
  private readonly source = Signal.create<void>();
  public get onFilterChanged(): Signal<void> {
    return this.source.signal;
  }
  setFilter(): null {
    this.source.trigger();
    return null;
  }
  isMatching(): boolean {
    return false;
  }
}

function row(idx: number, time: bigint): TimeSeries {
  return { idx, indexList: [idx], time, style: "" };
}

function makeEngine() {
  const collected: TimeSeries[] = [];
  const engine = new TriggerEngine<TimeSeries>(
    new NeverMatchFilter(),
    (p) => collected.push(p),
  );
  engine.Resize(2, 2);
  engine.setEnabled(true);
  return { engine, collected };
}

describe("TriggerEngine cross-plugin trigger indicator", () => {
  it("emits a trigger indicator when the triggered indexes match no buffered packet", () => {
    const { engine, collected } = makeEngine();
    const external = Signal.create<number[]>();
    engine.AttachExternalTrigger(external.signal);

    // Fill the pre-trigger window.
    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));

    // Trigger fires with indexes from another plugin — nothing here matches.
    external.trigger([999]);

    // Fill the post-trigger window, forcing the flush.
    engine.onPacket(row(12, 120n));
    engine.onPacket(row(13, 130n));

    const indicators = collected.filter((p) => p.indicator != null);
    expect(indicators).toHaveLength(1);
    expect(indicators[0].indicator?.variant).toBe("trigger");

    // Positioned at the trigger boundary: after the pre rows, before the post rows.
    const idxs = collected.map((p) => p.idx);
    const indicatorPos = collected.findIndex((p) => p.indicator != null);
    expect(idxs.slice(0, indicatorPos)).toEqual([10, 11]);
    expect(idxs.slice(indicatorPos + 1)).toEqual([12, 13]);

    // Anchored to the first post-trigger packet's time.
    expect(collected[indicatorPos].time).toBe(120n);

    // No row was highlighted since none matched.
    expect(collected.some((p) => p.style === "trigger-row")).toBe(false);
  });

  it("matches on the full indexList, not just the row idx", () => {
    const { engine, collected } = makeEngine();
    const external = Signal.create<number[]>();
    engine.AttachExternalTrigger(external.signal);

    // An interpreted row whose idx is 10 but that consumed raw indexes 10 and 11.
    engine.onPacket({ idx: 10, indexList: [10, 11], time: 100n, style: "" });
    engine.onPacket(row(20, 110n));

    // Trigger references a consumed index (11), not the row's idx.
    external.trigger([11]);

    engine.onPacket(row(30, 120n));
    engine.onPacket(row(31, 130n));

    expect(collected.some((p) => p.indicator != null)).toBe(false);
    const highlighted = collected.filter((p) => p.style === "trigger-row");
    expect(highlighted.map((p) => p.idx)).toEqual([10]);
  });

  it("highlights the matching row and emits no indicator when a buffered packet matches", () => {
    const { engine, collected } = makeEngine();
    const external = Signal.create<number[]>();
    engine.AttachExternalTrigger(external.signal);

    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));

    external.trigger([11]);

    engine.onPacket(row(12, 120n));
    engine.onPacket(row(13, 130n));

    expect(collected.some((p) => p.indicator != null)).toBe(false);
    const highlighted = collected.filter((p) => p.style === "trigger-row");
    expect(highlighted.map((p) => p.idx)).toEqual([11]);
  });
});
