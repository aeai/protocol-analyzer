import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {AnalyzerPacket} from "../../sdk";
export function useWebSocket() {
    const wsRef = useRef(null);
    const [connectionState, setConnectionState] = useState("connecting");
    const [messages, setMessages] = useState<AnalyzerPacket[]>([]);
    useEffect(() => {
      console.log(import.meta.env.MODE);
      const wshost = import.meta.env.MODE == "development" ? "192.168.40.154" : location.host;
      let url = `ws://${wshost}/ws`;
      let isMounted = false;
      let reconnectTimer = null;
      function uint8ArrayToHex(bytes: Uint8Array):string {
        return Array.from(bytes)
                .map(b => b.toString(16).padStart(2, "0").toUpperCase())
                .join(" ");
      }

      function bytesToLong(bytes: Uint8Array):BigInt {
        let value = 0n;

        for (const b of bytes) {
            value = (value << 8n) | BigInt(b);
        }

        return value;
      }

      function connect() {
        setConnectionState("connecting");
        isMounted = true;
        try {
            const ws = new WebSocket(url);
            ws.binaryType = "arraybuffer";
            wsRef.current = ws;

            ws.onopen = () => {
                if (!isMounted) return;
                setConnectionState("open");
                console.log("WS connected");
            };

            ws.onclose = () => {
                if (!isMounted) return;
                console.log("WS disconnected");
                setConnectionState("closed");
                reconnectTimer = setTimeout(connect, 2000);
            };

            ws.onerror = () => {
                if (!isMounted) return;
                setConnectionState("error");
                console.log("WS error");
            };

            ws.onmessage = (event) => {
                if (!isMounted) return;
                const chunks = [];
                const eventBytes = new Uint8Array(event.data);
                console.log("WS message:", eventBytes);
               
                for (let i = 0; i < eventBytes.length; i += 12) {
                    chunks.push(eventBytes.slice(i, i + 12));
                }
                
                for (const chunk of chunks) {
                    let protocolNum = (chunk[0] >> 5) & 0x07;
                    let protocolStr;
                    let channel = chunk[1];
                    let payload = chunk.slice(8, 12);
                    const timestamp = bytesToLong(chunk.slice(2, 7));
                    console.log("WS proto:", protocolNum);
                    switch (protocolNum) {
                        case 0:
                        protocolStr = "UNKNOWN";
                        break;
                        case 1:
                        protocolStr = "UART";
                        break;

                        case 2:
                        protocolStr = "I2C";
                        break;

                        case 3:
                        protocolStr = "CAN";
                        break;

                        default:
                        protocolStr = "INVALID";
                        break;
                    }

                const msg: AnalyzerPacket = {
                    id: "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
                    time: timestamp,
                    channel,
                    protocol: protocolStr,
                    raw: uint8ArrayToHex(payload)
                };
                    setMessages((prev) => [msg,...prev]);
                }
            };
        } catch (err) {
            console.error("WS connect failed:", err);
            setConnectionState("error");
        }
    }

    connect();
    return () => {
        isMounted = false;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (wsRef.current) wsRef.current.close();
    };
    }, []);

    return {
        connectionState,
        messages
    };
}