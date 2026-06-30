import { ProtocolType } from "../../sdk";
import {
  AnalyzerPlugin,
  AnalyzerPluginFactory,
  AnalyzerPluginFactoryCreationSettingsProp,
} from "../../sdk/AnalyzerPlugin";
import { I2cPluginFactory } from "./i2c/I2cPlugin";
import { RawPlugin, RawPluginFactory } from "./RawPlugin";
import { UartPluginFactory } from "./uart/UartPlugin";

export class PluginRepository {
  private readonly builtInPluginFactories: AnalyzerPluginFactory[] = [
    RawPluginFactory,
    UartPluginFactory,
    I2cPluginFactory,
  ];

  private readonly factories = new Map<string, AnalyzerPluginFactory>();

  constructor() {
    for (const factory of this.builtInPluginFactories) {
      this.add(factory);
    }
  }

  public getAll(): readonly AnalyzerPluginFactory[] {
    return Array.from(this.factories.values());
  }

  public getById(id: string): AnalyzerPluginFactory | undefined {
    return this.factories.get(id);
  }

  public add(factory: AnalyzerPluginFactory): void {
    if (this.factories.has(factory.id)) {
      throw new Error(`Plugin factory already registered: ${factory.id}`);
    }

    this.factories.set(factory.id, factory);
  }

  public remove(id: string): void {
    this.factories.delete(id);
  }
}
