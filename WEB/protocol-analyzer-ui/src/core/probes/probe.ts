export enum ProbeType {
  Unknown = 0,
  Standard = 1,
}

export interface Probe {
  friendlyName: string;
  id: string;
  slot: number;
  type: ProbeType;
}

export interface ProbeFactory {
  type: ProbeType;
  create(slot: number, id: string, data: Uint8Array): Probe;
}
