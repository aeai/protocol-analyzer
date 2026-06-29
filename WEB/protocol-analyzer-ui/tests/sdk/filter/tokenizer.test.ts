import { describe, expect, it } from "vitest";
import { tokenize } from "../../../src/sdk/filter/tokenizer";

describe("tokenize", () => {
  it("splits on the delimiter at paren depth zero", () => {
    const tokens = tokenize("a b c", " ");

    expect(tokens).toEqual([
      { value: "a", position: 0 },
      { value: "b", position: 2 },
      { value: "c", position: 4 },
    ]);
  });

  it("keeps the delimiter inside double quotes", () => {
    const tokens = tokenize('"a b" c', " ");

    expect(tokens).toEqual([
      { value: '"a b"', position: 0 },
      { value: "c", position: 6 },
    ]);
  });

  it("does not split inside brackets", () => {
    const tokens = tokenize("x:[0:1] y", " ");

    expect(tokens).toEqual([
      { value: "x:[0:1]", position: 0 },
      { value: "y", position: 8 },
    ]);
  });

  it("does not split inside parentheses", () => {
    const tokens = tokenize("(a b) c", " ");

    expect(tokens).toEqual([
      { value: "(a b)", position: 0 },
      { value: "c", position: 6 },
    ]);
  });

  it("treats an escaped delimiter as a literal character", () => {
    const tokens = tokenize("a\\ b", " ");

    expect(tokens.length).toBe(1);
    expect(tokens[0].value).toBe("a b");
  });

  it("ignores empty segments from consecutive delimiters", () => {
    const tokens = tokenize("a  b", " ");

    expect(tokens).toEqual([
      { value: "a", position: 0 },
      { value: "b", position: 2 },
    ]);
  });

  it("flushes a trailing token with no terminating delimiter", () => {
    const tokens = tokenize("a b ", " ");

    expect(tokens).toEqual([
      { value: "a", position: 0 },
      { value: "b", position: 2 },
    ]);
  });

  it("applies posOffset to every reported position", () => {
    const tokens = tokenize("a b", " ", 10);

    expect(tokens).toEqual([
      { value: "a", position: 10 },
      { value: "b", position: 12 },
    ]);
  });

  it("returns an empty array for empty input", () => {
    expect(tokenize("", " ")).toEqual([]);
  });

  it("returns the whole string when the delimiter is absent", () => {
    expect(tokenize("abc", " ")).toEqual([{ value: "abc", position: 0 }]);
  });
});
