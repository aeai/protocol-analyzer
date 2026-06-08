export enum ProtocolType {
    UART,
    SPI,
    I2C
}

export interface AnalyzerPacket {
    id: string;
    time: BigInt;
    channel: number;
    protocol: string;
    raw: string;
}

