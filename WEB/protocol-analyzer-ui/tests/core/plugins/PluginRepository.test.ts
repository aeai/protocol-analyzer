import { describe, expect, it } from "vitest";
import { PluginRepository } from "../../../src/core/plugins/PluginRepository";
import { AnalyzerPluginFactory } from "../../../src/sdk/AnalyzerPlugin";
import { ProtocolType } from "../../../src/sdk/AnalyzerPacket";

function fakeFactory(id: string): AnalyzerPluginFactory {
  return {
    id,
    baseName: id,
    protocol: ProtocolType.UNKNOWN,
    description: id,
    CreationSettingsView: (() => null) as never,
    createDefaultSettings: () => null,
    create: () => {
      throw new Error("not used in this test");
    },
  };
}

describe("PluginRepository", () => {
  it("pre-registers the built-in factories", () => {
    const repo = new PluginRepository();

    expect(repo.getById("raw")).toBeDefined();
    expect(repo.getById("uart")).toBeDefined();
    expect(repo.getById("i2c")).toBeDefined();
    expect(repo.getAll()).toHaveLength(3);
  });

  it("returns undefined for an unknown id", () => {
    const repo = new PluginRepository();
    expect(repo.getById("nope")).toBeUndefined();
  });

  it("throws when registering a duplicate id", () => {
    const repo = new PluginRepository();

    expect(() => repo.add(fakeFactory("raw"))).toThrow(
      "Plugin factory already registered: raw",
    );
  });

  it("adds and removes a custom factory", () => {
    const repo = new PluginRepository();
    const factory = fakeFactory("custom");

    repo.add(factory);
    expect(repo.getById("custom")).toBe(factory);

    repo.remove("custom");
    expect(repo.getById("custom")).toBeUndefined();
  });
});
