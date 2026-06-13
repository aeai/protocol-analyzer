import { RingBuffer, AnalyzerPacket } from "../sdk";

export class AnalyzerRuntime {
  public readonly packets = new RingBuffer<AnalyzerPacket>(10_000);
}
