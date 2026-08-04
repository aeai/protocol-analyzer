import { ComponentType } from "preact";
import { StandardProbeScreen } from "../screens/StandardProbeScreen";
import type { AnalyzerRuntime } from "../system/analyzerRuntime";
import { Probe, ProbeFactory, ProbeType } from "./probe";
import { StandardProbeFactory } from "./standardProbe";

export type ProbeScreenProps = {
  probe: Probe;
  runtime: AnalyzerRuntime;
};

export const DEFAULT_PROBE_NAV_ICON = "nav-icon-probes";

export const probeScreenComponents: Partial<
  Record<ProbeType, ComponentType<ProbeScreenProps>>
> = {
  [ProbeType.Standard]: StandardProbeScreen,
};

export const probeNavIcons: Partial<Record<ProbeType, string>> = {
  [ProbeType.Standard]: "nav-icon-standard-probe",
};

export class ProbeRepository {
  private readonly probeFactories: ProbeFactory[] = [StandardProbeFactory];

  private readonly factories = new Map<ProbeType, ProbeFactory>();

  constructor() {
    for (const factory of this.probeFactories) {
      this.add(factory);
    }
  }

  public getAll(): readonly ProbeFactory[] {
    return Array.from(this.factories.values());
  }

  public getByType(type: ProbeType): ProbeFactory | undefined {
    return this.factories.get(type);
  }

  public getScreenComponent(
    type: ProbeType,
  ): ComponentType<ProbeScreenProps> | undefined {
    return probeScreenComponents[type];
  }

  public getNavIcon(type: ProbeType): string {
    return probeNavIcons[type] ?? DEFAULT_PROBE_NAV_ICON;
  }

  public add(factory: ProbeFactory): void {
    if (this.factories.has(factory.type)) {
      throw new Error(`Probe factory already registered: ${factory.type}`);
    }

    this.factories.set(factory.type, factory);
  }

  public remove(type: ProbeType): void {
    this.factories.delete(type);
  }
}
