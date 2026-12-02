import { ChannelPort } from "../../sdk/ChannelPort";

export enum ProbeType {
  Unknown = "",
  Standard = "d911ff1e-8989-4d13-93ad-11ad04972db8",
}

export interface Probe {
  friendlyName: string;
  id: string;
  slot: number;
  type: ProbeType;
  describePorts(): ChannelPort[];
}

export interface ProbeFactory {
  type: ProbeType;
  create(slot: number, id: string, data: Uint8Array): Probe;
}
