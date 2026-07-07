import { describe, expect, it } from "vitest";
import { UartData } from "../../../../src/core/plugins/uart/UartData";
import { AnalyzerPacket, ProtocolType } from "../../../../src/sdk/AnalyzerPacket";
import { MatchingFilterModel } from "../../../../src/sdk/filter/FilterModel";
import { Signal } from "../../../../src/sdk/Signal";

// addCharacter only reads payload[3] (the 4th byte) as the character.
function charPacket(ch: string, time: bigint): AnalyzerPacket {
  const payload = new Uint8Array(4);
  payload[3] = ch.charCodeAt(0);
  return {
    idx: 0,
    indexList: [0],
    time,
    style: "",
    channel: 0,
    protocol: ProtocolType.UART,
    payload,
  };
}

// A filter model that lets every line through, so tests exercise UartData alone.
function acceptAll<T>(): MatchingFilterModel<T> {
  return {
    filterTerms: [],
    currentFilter: "",
    setFilter: () => null,
    isMatching: () => true,
    onFilterChanged: Signal.create<void>().signal,
  };
}

const NO_LIMIT = 1000;

describe("UartData", () => {
  describe("construction", () => {
    it("throws for a non-positive capacity", () => {
      expect(() => new UartData(0, "\n", NO_LIMIT, acceptAll(), acceptAll())).toThrow(
        "UartData capacity must be greater than zero",
      );
      expect(
        () => new UartData(-1, "\n", NO_LIMIT, acceptAll(), acceptAll()),
      ).toThrow("UartData capacity must be greater than zero");
    });

    it("starts empty", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());
      expect(d.count).toBe(0);
    });
  });

  describe("character accumulation", () => {
    it("accumulates characters into a single in-progress line", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());

      d.addCharacter(charPacket("H", 1n), true);
      d.addCharacter(charPacket("i", 2n), true);

      expect(d.count).toBe(1);
      expect(d.get(0).payload).toBe("Hi");
      expect(d.get(0).receive).toBe(true);
    });

    it("stamps the line time from the first character only", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());

      d.addCharacter(charPacket("H", 5n), true);
      d.addCharacter(charPacket("i", 9n), true);

      expect(d.get(0).time).toBe(5n);
    });
  });

  describe("delimiter handling", () => {
    it("finishes the line on the delimiter and does not store the delimiter", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());

      d.addCharacter(charPacket("H", 1n), true);
      d.addCharacter(charPacket("i", 2n), true);
      d.addCharacter(charPacket("\n", 3n), true);

      expect(d.count).toBe(1);
      expect(d.get(0).payload).toBe("Hi");
    });

    it("starts a fresh empty line after the delimiter", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());

      d.addCharacter(charPacket("H", 1n), true);
      d.addCharacter(charPacket("i", 2n), true);
      d.addCharacter(charPacket("\n", 3n), true);
      d.addCharacter(charPacket("X", 4n), true);

      expect(d.count).toBe(2);
      expect(d.get(0).payload).toBe("Hi");
      expect(d.get(1).payload).toBe("X");
    });
  });

  describe("max line length", () => {
    it("finishes a line once it reaches maxLineLength and drops the triggering char", () => {
      const d = new UartData(100, "\n", 3, acceptAll(), acceptAll());

      d.addCharacter(charPacket("a", 1n), true);
      d.addCharacter(charPacket("b", 2n), true);
      d.addCharacter(charPacket("c", 3n), true);
      // 4th char triggers the finish; the char itself is not stored.
      d.addCharacter(charPacket("d", 4n), true);

      expect(d.get(0).payload).toBe("abc");

      // The next char begins a new line; "d" was dropped.
      d.addCharacter(charPacket("e", 5n), true);
      expect(d.get(1).payload).toBe("e");
    });
  });

  describe("Rx/Tx interleave and ordering", () => {
    it("returns a single in-progress line regardless of direction", () => {
      // Regression guard: previously get() returned undefined when only one
      // direction was in progress, even though count included it.
      const rxOnly = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());
      rxOnly.addCharacter(charPacket("A", 5n), true);
      expect(rxOnly.count).toBe(1);
      expect(rxOnly.get(0).payload).toBe("A");
      expect(rxOnly.get(0).receive).toBe(true);

      const txOnly = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());
      txOnly.addCharacter(charPacket("B", 5n), false);
      expect(txOnly.count).toBe(1);
      expect(txOnly.get(0).payload).toBe("B");
      expect(txOnly.get(0).receive).toBe(false);
    });

    it("orders two in-progress lines by time, earliest first", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());

      d.addCharacter(charPacket("R", 5n), true); // Rx at t=5
      d.addCharacter(charPacket("T", 3n), false); // Tx at t=3

      expect(d.count).toBe(2);
      expect(d.get(0).payload).toBe("T"); // earlier time
      expect(d.get(0).receive).toBe(false);
      expect(d.get(1).payload).toBe("R");
      expect(d.get(1).receive).toBe(true);
    });

    it("counts finished history plus in-progress lines", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());

      d.addCharacter(charPacket("H", 1n), true);
      d.addCharacter(charPacket("\n", 2n), true); // finish one Rx line
      d.addCharacter(charPacket("R", 5n), true); // in-progress Rx
      d.addCharacter(charPacket("T", 3n), false); // in-progress Tx

      expect(d.count).toBe(3); // 1 history + 2 pending
    });
  });

  describe("bounds", () => {
    it("throws RangeError for out-of-range indices", () => {
      const d = new UartData(100, "\n", NO_LIMIT, acceptAll(), acceptAll());
      d.addCharacter(charPacket("A", 1n), true);

      expect(() => d.get(-1)).toThrow(RangeError);
      expect(() => d.get(-1)).toThrow("UartData index out of range");
      expect(() => d.get(1)).toThrow(RangeError);
      expect(() => d.get(1)).toThrow("UartData index out of range");
    });
  });
});
