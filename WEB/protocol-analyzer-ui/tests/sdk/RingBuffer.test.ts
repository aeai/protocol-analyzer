import { describe, expect, it } from "vitest";
import { MutableRingBuffer } from "../../src/sdk/RingBuffer";

describe("RingBuffer", () => {
  it("creates an empty buffer with the default capacity", () => {
    const rb = new MutableRingBuffer<number>();

    expect(rb.capacity).toBe(100);
    expect(rb.count).toBe(0);
  });

  it("creates an empty buffer with a custom capacity", () => {
    const rb = new MutableRingBuffer<number>(3);

    expect(rb.capacity).toBe(3);
    expect(rb.count).toBe(0);
  });

  it("throws if capacity is zero", () => {
    expect(() => new MutableRingBuffer<number>(0)).toThrow(
      "RingBuffer capacity must be greater than zero",
    );
  });

  it("throws if capacity is negative", () => {
    expect(() => new MutableRingBuffer<number>(-1)).toThrow(
      "RingBuffer capacity must be greater than zero",
    );
  });

  it("stores one pushed item", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);

    expect(rb.count).toBe(1);
    expect(rb.get(0)).toBe(10);
  });

  it("stores multiple pushed items in order before reaching capacity", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);
    rb.push(20);
    rb.push(30);

    expect(rb.count).toBe(3);
    expect(rb.get(0)).toBe(10);
    expect(rb.get(1)).toBe(20);
    expect(rb.get(2)).toBe(30);
  });

  it("does not increase count above capacity", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);
    rb.push(20);
    rb.push(30);
    rb.push(40);
    rb.push(50);

    expect(rb.count).toBe(3);
  });

  it("overwrites the oldest item when capacity is exceeded", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);
    rb.push(20);
    rb.push(30);
    rb.push(40);

    expect(rb.count).toBe(3);
    expect(rb.get(0)).toBe(20);
    expect(rb.get(1)).toBe(30);
    expect(rb.get(2)).toBe(40);
  });

  it("keeps the newest capacity items after many pushes", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(1);
    rb.push(2);
    rb.push(3);
    rb.push(4);
    rb.push(5);
    rb.push(6);
    rb.push(7);

    expect(rb.count).toBe(3);
    expect(rb.get(0)).toBe(5);
    expect(rb.get(1)).toBe(6);
    expect(rb.get(2)).toBe(7);
  });

  it("works with capacity of one", () => {
    const rb = new MutableRingBuffer<number>(1);

    rb.push(10);

    expect(rb.count).toBe(1);
    expect(rb.get(0)).toBe(10);

    rb.push(20);

    expect(rb.count).toBe(1);
    expect(rb.get(0)).toBe(20);

    rb.push(30);

    expect(rb.count).toBe(1);
    expect(rb.get(0)).toBe(30);
  });

  it("throws when reading from an empty buffer", () => {
    const rb = new MutableRingBuffer<number>(3);

    expect(() => rb.get(0)).toThrow(RangeError);
    expect(() => rb.get(0)).toThrow("RingBuffer index out of range");
  });

  it("throws when index is negative", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);

    expect(() => rb.get(-1)).toThrow(RangeError);
    expect(() => rb.get(-1)).toThrow("RingBuffer index out of range");
  });

  it("throws when index is equal to count", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);
    rb.push(20);

    expect(() => rb.get(2)).toThrow(RangeError);
    expect(() => rb.get(2)).toThrow("RingBuffer index out of range");
  });

  it("throws when index is greater than count", () => {
    const rb = new MutableRingBuffer<number>(3);

    rb.push(10);

    expect(() => rb.get(99)).toThrow(RangeError);
    expect(() => rb.get(99)).toThrow("RingBuffer index out of range");
  });

  it("supports storing strings", () => {
    const rb = new MutableRingBuffer<string>(2);

    rb.push("hello");
    rb.push("world");

    expect(rb.get(0)).toBe("hello");
    expect(rb.get(1)).toBe("world");

    rb.push("again");

    expect(rb.get(0)).toBe("world");
    expect(rb.get(1)).toBe("again");
  });

  it("supports storing objects", () => {
    type Packet = {
      id: number;
      payload: string;
    };

    const rb = new MutableRingBuffer<Packet>(2);

    const packetA = { id: 1, payload: "a" };
    const packetB = { id: 2, payload: "b" };
    const packetC = { id: 3, payload: "c" };

    rb.push(packetA);
    rb.push(packetB);
    rb.push(packetC);

    expect(rb.get(0)).toBe(packetB);
    expect(rb.get(1)).toBe(packetC);
  });
});
