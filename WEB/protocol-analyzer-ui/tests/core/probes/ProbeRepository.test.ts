import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROBE_NAV_ICON,
  ProbeRepository,
} from "../../../src/core/probes/ProbeRepository";
import { ProbeType } from "../../../src/core/probes/probe";
import { StandardProbe } from "../../../src/core/probes/standardProbe";
import { StandardProbeScreen } from "../../../src/core/screens/StandardProbeScreen";
import { ProtocolType } from "../../../src/sdk/AnalyzerPacket";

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

  it("describes its ports with slot-prefixed labels", () => {
    const repo = new ProbeRepository();
    const probe = repo
      .getByType(ProbeType.Standard)!
      .create(
        2,
        "probe-b",
        new Uint8Array([0x00, 4, 12, 0x00, 5, 13, 0x01, 20, 0x01, 21]),
      );

    expect(probe.describePorts()).toEqual([
      {
        key: "S3:uart:1",
        label: "S3 Standard Probe · UART 1",
        protocol: ProtocolType.UART,
        channels: { rx: 4, tx: 12 },
      },
      {
        key: "S3:uart:2",
        label: "S3 Standard Probe · UART 2",
        protocol: ProtocolType.UART,
        channels: { rx: 5, tx: 13 },
      },
      {
        key: "S3:i2c:1",
        label: "S3 Standard Probe · I2C 1",
        protocol: ProtocolType.I2C,
        channels: { bus: 20 },
      },
      {
        key: "S3:i2c:2",
        label: "S3 Standard Probe · I2C 2",
        protocol: ProtocolType.I2C,
        channels: { bus: 21 },
      },
    ]);
  });

  it("leaves out absent channels and ports with no channel", () => {
    const repo = new ProbeRepository();
    const probe = repo
      .getByType(ProbeType.Standard)!
      .create(
        0,
        "probe-a",
        new Uint8Array([0x00, 0, 0xff, 0x00, 0xff, 0xff, 0x01, 16, 0x01, 17]),
      );

    const ports = probe.describePorts();
    expect(ports.map((p) => p.key)).toEqual([
      "S1:uart:1",
      "S1:i2c:1",
      "S1:i2c:2",
    ]);
    expect(ports[0].channels).toEqual({ rx: 0, tx: undefined });
  });
});
