import { describe, expect, it } from "vitest";
import { compileGlob } from "../../../src/sdk/filter/glob";

describe("compileGlob", () => {
  it("matches a '*' run including empty", () => {
    const m = compileGlob("al*ma");

    expect(m("alma")).toBe(true);
    expect(m("alkortema")).toBe(true);
    expect(m("alXYZma")).toBe(true);
  });

  it("anchors to the whole string", () => {
    const m = compileGlob("al*ma");

    expect(m("xalmay")).toBe(false);
    expect(m("alm")).toBe(false);
    expect(m("ama")).toBe(false);
  });

  it("treats '?' as exactly one character", () => {
    const m = compileGlob("al?a");

    expect(m("alza")).toBe(true);
    expect(m("alpa")).toBe(true);
    expect(m("ala")).toBe(false);
    expect(m("alxxa")).toBe(false);
  });

  it("requires a trailing character for a trailing '?'", () => {
    const m = compileGlob("ready?");

    expect(m("readyX")).toBe(true);
    expect(m("ready!")).toBe(true);
    expect(m("ready")).toBe(false);
    expect(m("readyXY")).toBe(false);
  });

  it("matches everything with a bare '*'", () => {
    const m = compileGlob("*");

    expect(m("")).toBe(true);
    expect(m("anything")).toBe(true);
  });

  it("supports leading and trailing stars (contains)", () => {
    const m = compileGlob("*foo*");

    expect(m("foo")).toBe(true);
    expect(m("afool")).toBe(true);
    expect(m("xfooy")).toBe(true);
    expect(m("fo o")).toBe(false);
  });

  it("does exact matching when there is no wildcard", () => {
    const m = compileGlob("alma");

    expect(m("alma")).toBe(true);
    expect(m("almar")).toBe(false);
    expect(m("")).toBe(false);
  });

  it("matches only the empty string for an empty pattern", () => {
    const m = compileGlob("");

    expect(m("")).toBe(true);
    expect(m("a")).toBe(false);
  });

  it("treats special characters as literals", () => {
    const exact = compileGlob("a.b");
    expect(exact("a.b")).toBe(true);
    expect(exact("axb")).toBe(false);

    const withStar = compileGlob("a.b*");
    expect(withStar("a.bXY")).toBe(true);
    expect(withStar("axbXY")).toBe(false);
  });

  it("is case-sensitive by default", () => {
    const m = compileGlob("AL*MA");

    expect(m("ALMA")).toBe(true);
    expect(m("alma")).toBe(false);
  });

  it("can match case-insensitively", () => {
    const m = compileGlob("AL*MA", { caseInsensitive: true });

    expect(m("alma")).toBe(true);
    expect(m("AlKoRtEmA")).toBe(true);
  });
});
