import { describe, expect, it } from "vitest";
import {
  TriggerConfigurable,
  TriggerEngine,
} from "../../../src/core/system/TriggerEngine";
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

class MatchIdxFilter implements MatchingFilterModel<TimeSeries> {
  filterTerms = [];
  currentFilter = "";
  private readonly source = Signal.create<void>();
  constructor(private readonly matchIdx: number) {}
  public get onFilterChanged(): Signal<void> {
    return this.source.signal;
  }
  setFilter(): null {
    this.source.trigger();
    return null;
  }
  isMatching(packet: TimeSeries): boolean {
    return packet.idx === this.matchIdx;
  }
}

function row(idx: number, time: bigint): TimeSeries {
  return { idx, indexList: [idx], time, style: "" };
}

// A stand-in master exposing only what AttachExternalTrigger consumes:
// the onTrigger and onFlush signals.
function fakeMaster() {
  const trigger = Signal.create<number[]>();
  const flush = Signal.create<void>();
  const master = {
    onTrigger: trigger.signal,
    onFlush: flush.signal,
  } as unknown as TriggerConfigurable;
  return {
    master,
    fireTrigger: (indexes: number[]) => trigger.trigger(indexes),
    fireFlush: () => flush.trigger(),
  };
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

describe("TriggerEngine single-shot cross-plugin trigger indicator", () => {
  it("emits a trigger indicator when the triggered indexes match no buffered packet", () => {
    const { engine, collected } = makeEngine();
    const { master, fireTrigger } = fakeMaster();
    engine.AttachExternalTrigger(master);

    // Fill the pre-trigger window.
    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));

    // Trigger fires with indexes from another plugin — nothing here matches.
    fireTrigger([999]);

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
    const { master, fireTrigger } = fakeMaster();
    engine.AttachExternalTrigger(master);

    // An interpreted row whose idx is 10 but that consumed raw indexes 10 and 11.
    engine.onPacket({ idx: 10, indexList: [10, 11], time: 100n, style: "" });
    engine.onPacket(row(20, 110n));

    // Trigger references a consumed index (11), not the row's idx.
    fireTrigger([11]);

    engine.onPacket(row(30, 120n));
    engine.onPacket(row(31, 130n));

    expect(collected.some((p) => p.indicator != null)).toBe(false);
    const highlighted = collected.filter((p) => p.style === "trigger-row");
    expect(highlighted.map((p) => p.idx)).toEqual([10]);
  });

  it("highlights the matching row and emits no indicator when a buffered packet matches", () => {
    const { engine, collected } = makeEngine();
    const { master, fireTrigger } = fakeMaster();
    engine.AttachExternalTrigger(master);

    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));

    fireTrigger([11]);

    engine.onPacket(row(12, 120n));
    engine.onPacket(row(13, 130n));

    expect(collected.some((p) => p.indicator != null)).toBe(false);
    const highlighted = collected.filter((p) => p.style === "trigger-row");
    expect(highlighted.map((p) => p.idx)).toEqual([11]);
  });
});

describe("TriggerEngine continuous mode", () => {
  it("follower flushes a partial post window when the master signals flush", () => {
    const { engine, collected } = makeEngine();
    engine.setMode("continuous");
    const { master, fireTrigger, fireFlush } = fakeMaster();
    engine.AttachExternalTrigger(master);

    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));

    fireTrigger([999]);

    // Only one post packet — the window is not full.
    engine.onPacket(row(12, 120n));

    // The master closes the window before the follower's post filled.
    fireFlush();

    // Everything the follower held is flushed: pre + the single post packet.
    // (An indicator sits at the boundary since [999] matched no buffered row.)
    const idxs = collected
      .filter((p) => p.indicator == null)
      .map((p) => p.idx);
    expect(idxs).toEqual([10, 11, 12]);
    // Re-armed and ready for the next cycle.
    expect(engine.status).toBe("armed");
  });

  it("follower freezes its post buffer at capacity ('up to N')", () => {
    const { engine, collected } = makeEngine();
    engine.setMode("continuous");
    const { master, fireTrigger, fireFlush } = fakeMaster();
    engine.AttachExternalTrigger(master);

    engine.onPacket(row(10, 100n));

    fireTrigger([999]);

    // Post capacity is 2 — the third post packet is dropped, not overwritten.
    engine.onPacket(row(20, 200n));
    engine.onPacket(row(21, 210n));
    engine.onPacket(row(22, 220n));

    fireFlush();

    const idxs = collected.map((p) => p.idx).filter((i) => i != null);
    expect(idxs).toContain(20);
    expect(idxs).toContain(21);
    expect(idxs).not.toContain(22);
  });

  it("a follower does not flush its rolling pre-buffer before it is triggered", () => {
    const { engine, collected } = makeEngine();
    engine.setMode("continuous");
    const { master, fireFlush } = fakeMaster();
    engine.AttachExternalTrigger(master);

    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));

    // Master flush while this follower is still armed (never triggered): the
    // pre-buffer must not be emitted.
    fireFlush();

    expect(collected).toHaveLength(0);
    expect(engine.status).toBe("armed");
  });

  it("master closes the window on its own post-full and broadcasts onFlush", () => {
    const collected: TimeSeries[] = [];
    const engine = new TriggerEngine<TimeSeries>(
      new MatchIdxFilter(11),
      (p) => collected.push(p),
    );
    engine.Resize(2, 2);
    engine.setMode("continuous");
    engine.DetachExternalTrigger(); // become the master (local control)
    engine.setEnabled(true);

    let flushes = 0;
    engine.onFlush.subscribe(() => flushes++);

    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n)); // matches → arms the post window
    expect(engine.status).toBe("triggered");

    engine.onPacket(row(12, 120n));
    engine.onPacket(row(13, 130n)); // post full → flush + broadcast

    expect(flushes).toBe(1);
    expect(engine.status).toBe("armed");
    expect(collected.map((p) => p.idx)).toEqual([10, 11, 12, 13]);
    // The matching row is highlighted, and no indicator is emitted.
    expect(collected.some((p) => p.indicator != null)).toBe(false);
    expect(collected.find((p) => p.idx === 11)?.style).toBe("trigger-row");
  });
});

describe("TriggerEngine.setEnabled", () => {
  it("does not throw when the trigger was never resized (null buffers)", () => {
    // A fresh engine has null pre/post buffers until Resize() is called;
    // toggling enabled must not dereference them.
    const engine = new TriggerEngine<TimeSeries>(
      new NeverMatchFilter(),
      () => {},
    );

    expect(() => engine.setEnabled(false)).not.toThrow();
    expect(() => engine.setEnabled(true)).not.toThrow();
    expect(engine.status).toBe("armed");
  });
});

describe("TriggerEngine manual rearm", () => {
  it("re-arms a stopped single-shot trigger", () => {
    const { engine } = makeEngine();
    const { master, fireTrigger } = fakeMaster();
    engine.AttachExternalTrigger(master);

    engine.onPacket(row(10, 100n));
    engine.onPacket(row(11, 110n));
    fireTrigger([999]);
    engine.onPacket(row(12, 120n));
    engine.onPacket(row(13, 130n));
    expect(engine.status).toBe("stopped");

    engine.Rearm();
    expect(engine.status).toBe("armed");
  });

  it("is a no-op in continuous mode", () => {
    const { engine } = makeEngine();
    engine.setMode("continuous");
    const { master, fireTrigger } = fakeMaster();
    engine.AttachExternalTrigger(master);

    fireTrigger([999]);
    expect(engine.status).toBe("triggered");

    engine.Rearm();
    expect(engine.status).toBe("triggered");
  });
});
