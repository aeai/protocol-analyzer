import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { AnalyzerPacket, protocolTypeFromNumber } from "../../sdk";
import { AnalyzerRuntime } from "../analyzerRuntime";

export function useWebSocket(
  runtime: AnalyzerRuntime,
  onPacketsChanged: () => void,
) {
  const wsRef = useRef(null);
  const indx = useRef<bigint>(0n);
  const [connectionState, setConnectionState] = useState("connecting");

  useEffect(() => {
    console.log(import.meta.env.MODE);
    const wshost =
      import.meta.env.MODE == "development" ? "192.168.40.154" : location.host;
    let url = `ws://${wshost}/ws`;
    let isMounted = false;
    let reconnectTimer = null;

    function bytesToLong(bytes: Uint8Array): bigint {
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
          const chunks: Uint8Array[] = [];
          const eventBytes = new Uint8Array(event.data);
          //console.log("WS message:", eventBytes);

          for (let i = 0; i < eventBytes.length; i += 12) {
            chunks.push(eventBytes.slice(i, i + 12));
          }

          for (const chunk of chunks) {
            let protocolNum = (chunk[0] >> 5) & 0x07;
            let channel = chunk[1];
            let payload = chunk.slice(8, 12);
            const timestamp = bytesToLong(chunk.slice(2, 7));
            const msg: AnalyzerPacket = {
              time: timestamp,
              channel,
              protocol: protocolTypeFromNumber(protocolNum),
              payload,
              idx: indx.current,
            };
            indx.current++;
            runtime.packets.push(msg);
            runtime.session.onPacketArrive(msg);
          }
          onPacketsChanged();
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
  }, [runtime]);

  return {
    connectionState,
  };
}
