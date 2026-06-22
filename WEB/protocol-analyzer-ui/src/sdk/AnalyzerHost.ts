import { AnalyzerPacket } from "./AnalyzerPacket";
import { RingBuffer } from "./RingBuffer";

export interface AnalyzerHost {
  readonly packets: RingBuffer<AnalyzerPacket>;
  requestRender(): void;
}
