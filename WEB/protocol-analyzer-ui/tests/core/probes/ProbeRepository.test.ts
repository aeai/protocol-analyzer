import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROBE_NAV_ICON,
  ProbeRepository,
} from "../../../src/core/probes/ProbeRepository";
import { ProbeType } from "../../../src/core/probes/probe";
import { StandardProbe } from "../../../src/core/probes/standardProbe";
import { StandardProbeScreen } from "../../../src/core/screens/StandardProbeScreen";

describe("ProbeRepository", () => {
  it("pre-registers the standard probe factory", () => {
    const repo = new ProbeRepository();

    expect(repo.getByType(ProbeType.Standard)).toBeDefined();
    expect(repo.getAll()).toHaveLength(1);
  });

  it("returns undefined for an unregistered probe type", () => {
    const repo = new ProbeRepository();

    expect(repo.getByType(ProbeType.Unknown)).toBeUndefined();
    expect(repo.getScreenComponent(ProbeType.Unknown)).toBeUndefined();
  });

  it("resolves the screen component for the standard probe", () => {
    const repo = new ProbeRepository();

    expect(repo.getScreenComponent(ProbeType.Standard)).toBe(
      StandardProbeScreen,
    );
  });

  it("falls back to the generic nav icon for unmapped types", () => {
    const repo = new ProbeRepository();

    expect(repo.getNavIcon(ProbeType.Standard)).toBe("nav-icon-standard-probe");
    expect(repo.getNavIcon(ProbeType.Unknown)).toBe(DEFAULT_PROBE_NAV_ICON);
  });

  it("creates probes that keep their slot and id", () => {
    const repo = new ProbeRepository();
    const factory = repo.getByType(ProbeType.Standard);

    const probe = factory.create(
      2,
      "probe-b",
      new Uint8Array([0x00, 4, 12, 0x00, 5, 13, 0x01, 20, 0x01, 21]),
    ) as StandardProbe;

    expect(probe.slot).toBe(2);
    expect(probe.id).toBe("probe-b");
    expect(probe.type).toBe(ProbeType.Standard);
    expect(probe.Uart1rx.index).toBe(4);
    expect(probe.Uart1tx.index).toBe(12);
    expect(probe.Uart2rx.index).toBe(5);
    expect(probe.Uart2tx.index).toBe(13);
    expect(probe.I2c1.index).toBe(20);
    expect(probe.I2c2.index).toBe(21);
  });
});
