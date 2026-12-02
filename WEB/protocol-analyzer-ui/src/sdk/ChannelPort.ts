import { ProtocolType } from "./AnalyzerPacket";

export interface ChannelPortLines {
  rx?: number;
  tx?: number;
  bus?: number;
}

export interface ChannelPort {
  key: string;
  label: string;
  protocol: ProtocolType;
  channels: ChannelPortLines;
}
