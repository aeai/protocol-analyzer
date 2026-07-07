import { beforeEach, describe, expect, it } from "vitest";
import {
  I2cInterpreter,
  I2cMessagePacket,
} from "../../../../src/core/plugins/i2c/I2cInterperter";
import { AnalyzerPacket, ProtocolType } from "../../../../src/sdk";
import { MatchingFilterModel } from "../../../../src/sdk/filter/FilterModel";
import { Signal } from "../../../../src/sdk/Signal";

// Flag bit layout — mirrors i2c_analyzer.sv localparams and the I2cFlag enum.
const FLAG = {
  Ack: 1 << 0,
  TransactionEnd: 1 << 1,
  InterruptStart: 1 << 2,
  InterruptStop: 1 << 3,
  RepeatStart: 1 << 4,
  AfterStart: 1 << 5,
  StartMarginal: 1 << 6,
  StopMarginal: 1 << 7,
} as const;

// Pass-through filter so finished messages always land in the filtered buffer.
class MatchAllFilter implements MatchingFilterModel<I2cMessagePacket> {
  filterTerms = [];
  currentFilter = "";
  private readonly source = Signal.create<void>();
  get onFilterChanged() {
    return this.source.signal;
  }
  setFilter() {
    return null;
  }
  isMatching() {
    return true;
  }
}

let idxCounter = 0;

// Build a wire packet the way webSocketParser produces it: payload is a 4-byte
// big-endian slice where byte[2] = meta flags and byte[3] = data.
function packet(data: number, flags: number): AnalyzerPacket {
  const idx = idxCounter++;
  return {
    idx,
    indexList: [idx],
    time: BigInt(idx),
    style: "",
    channel: 0,
    protocol: ProtocolType.I2C,
    payload: new Uint8Array([0, 0, flags, data]),
  };
}

function drain(interp: I2cInterpreter): I2cMessagePacket[] {
  const out: I2cMessagePacket[] = [];
  for (let i = 0; i < interp.count; i++) {
    out.push(interp.get(i));
  }
  return out;
}

describe("I2cInterpreter", () => {
  let interp: I2cInterpreter;

  beforeEach(() => {
    idxCounter = 0;
    interp = new I2cInterpreter(100, new MatchAllFilter(), new MatchAllFilter());
  });

  it("decodes a normal multi-byte write", () => {
    // address 0x50 write (0xA0), two data bytes, stop on the last.
    interp.addPacket(packet(0xa0, FLAG.AfterStart | FLAG.Ack));
    interp.addPacket(packet(0x11, FLAG.Ack));
    interp.addPacket(packet(0x22, FLAG.TransactionEnd | FLAG.Ack));

    const msgs = drain(interp);
    expect(msgs).toHaveLength(1);
    const m = msgs[0];
    expect(m.address).toBe(0x50);
    expect(m.read).toBe(false);
    expect(m.addressAckState).toBe("ack");
    expect(m.status).toBe("ok");
    expect(m.payload).toEqual([
      { data: 0x11, ack: "ack" },
      { data: 0x22, ack: "ack" },
    ]);
  });

  it("decodes an address-only transaction (AfterStart + TransactionEnd on one event)", () => {
    // i2cdetect-style probe: START, address, ACK, STOP — no data bytes.
    interp.addPacket(
      packet(0xa0, FLAG.AfterStart | FLAG.TransactionEnd | FLAG.Ack),
    );

    const msgs = drain(interp);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].status).toBe("ok");
    expect(msgs[0].address).toBe(0x50);
    expect(msgs[0].addressAckState).toBe("ack");
    expect(msgs[0].payload).toEqual([]);
  });

  it("drops a leading data byte when connected mid-transaction instead of throwing", () => {
    expect(() => interp.addPacket(packet(0x11, FLAG.Ack))).not.toThrow();
    expect(interp.count).toBe(0);

    // A proper transaction afterwards still decodes cleanly.
    interp.addPacket(packet(0xa0, FLAG.AfterStart | FLAG.Ack));
    interp.addPacket(packet(0x22, FLAG.TransactionEnd | FLAG.Ack));
    const msgs = drain(interp);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].payload).toEqual([{ data: 0x22, ack: "ack" }]);
  });

  it("splits a transaction on a repeated start", () => {
    interp.addPacket(packet(0xa0, FLAG.AfterStart | FLAG.Ack)); // write addr
    interp.addPacket(packet(0x33, FLAG.RepeatStart | FLAG.Ack)); // last byte + Sr
    interp.addPacket(packet(0xa1, FLAG.AfterStart | FLAG.Ack)); // read addr
    interp.addPacket(packet(0x44, FLAG.TransactionEnd | FLAG.Ack));

    const msgs = drain(interp);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].status).toBe("repeated_start");
    expect(msgs[0].read).toBe(false);
    expect(msgs[0].payload).toEqual([{ data: 0x33, ack: "ack" }]);
    expect(msgs[1].status).toBe("ok");
    expect(msgs[1].read).toBe(true);
    expect(msgs[1].payload).toEqual([{ data: 0x44, ack: "ack" }]);
  });

  it("flags a dropped transaction as data_loss when a new start arrives unterminated", () => {
    interp.addPacket(packet(0xa0, FLAG.AfterStart | FLAG.Ack)); // never terminated
    interp.addPacket(packet(0xb0, FLAG.AfterStart | FLAG.Ack)); // forces the flush
    interp.addPacket(packet(0x55, FLAG.TransactionEnd | FLAG.Ack));

    const msgs = drain(interp);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].status).toBe("data_loss");
    expect(msgs[0].address).toBe(0x50);
    expect(msgs[0].payload).toEqual([]);
    expect(msgs[1].status).toBe("ok");
    expect(msgs[1].address).toBe(0x58);
  });

  it("records NACK on the address byte", () => {
    interp.addPacket(packet(0xa0, FLAG.AfterStart)); // no Ack flag => nack
    interp.addPacket(packet(0x11, FLAG.TransactionEnd | FLAG.Ack));

    const msgs = drain(interp);
    expect(msgs[0].addressAckState).toBe("nack");
  });

  it("marks marginal start timing from the AfterStart event", () => {
    interp.addPacket(
      packet(0xa0, FLAG.AfterStart | FLAG.Ack | FLAG.StartMarginal),
    );
    interp.addPacket(packet(0x11, FLAG.TransactionEnd | FLAG.Ack));

    expect(drain(interp)[0].marginal).toBe(true);
  });
});
