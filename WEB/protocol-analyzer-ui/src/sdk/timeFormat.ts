import { Signal } from "./Signal";

export type TimeUnit = "ns" | "us" | "ms" | "s" | "auto";

export const TIME_UNITS: TimeUnit[] = ["auto", "ns", "us", "ms", "s"];

const DIVISORS: Record<Exclude<TimeUnit, "auto">, bigint> = {
  ns: 1n,
  us: 1_000n,
  ms: 1_000_000n,
  s: 1_000_000_000n,
};

const LABELS: Record<TimeUnit, string> = {
  auto: "Auto",
  ns: "ns",
  us: "µs",
  ms: "ms",
  s: "s",
};

export function timeUnitLabel(unit: TimeUnit): string {
  return LABELS[unit];
}

function resolveAuto(ns: bigint): Exclude<TimeUnit, "auto"> {
  const abs = ns < 0n ? -ns : ns;
  if (abs >= DIVISORS.s) return "s";
  if (abs >= DIVISORS.ms) return "ms";
  if (abs >= DIVISORS.us) return "us";
  return "ns";
}

const DECIMALS = 3;
const SCALE = 1_000n;

export function formatTimestamp(ns: bigint, unit: TimeUnit): string {
  const resolved = unit === "auto" ? resolveAuto(ns) : unit;
  const div = DIVISORS[resolved];
  const suffix = LABELS[resolved];

  if (div === 1n) {
    return `${ns} ${suffix}`;
  }

  const negative = ns < 0n;
  const abs = negative ? -ns : ns;

  const step = div / SCALE;
  const scaled = (abs + step / 2n) / step;
  const whole = scaled / SCALE;
  const frac = (scaled % SCALE).toString().padStart(DECIMALS, "0");

  return `${negative ? "-" : ""}${whole}.${frac} ${suffix}`;
}

const source = Signal.create<TimeUnit>();
let currentUnit: TimeUnit = "auto";

export const timeUnitChanged: Signal<TimeUnit> = source.signal;

export function getTimeUnit(): TimeUnit {
  return currentUnit;
}

export function setTimeUnit(unit: TimeUnit): void {
  if (unit === currentUnit) return;
  currentUnit = unit;
  source.trigger(unit);
}
