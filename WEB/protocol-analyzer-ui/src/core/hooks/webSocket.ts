import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { AnalyzerRuntime } from "../analyzerRuntime";
import { parseEventBuffer } from "./webSocketParser";

export function useWebSocket(
  runtime: AnalyzerRuntime,
  onPacketsChanged: () => void,
) {
  const wsRef = useRef(null);
  const indx = useRef<bigint>(0n);
  const [connectionState, setConnectionState] = useState("connecting");

  const sendCommand = useCallback((data: Uint8Array | ArrayBuffer): boolean => {
    const ws = wsRef.current;

    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn("WebSocket is not open, cannot send:", data);
      return false;
    }

    ws.send(data);
    return true;
  }, []);

  useEffect(() => {
    console.log(import.meta.env.MODE);
    const wshost =
      import.meta.env.MODE == "development" ? "192.168.40.154" : location.host;
    let url = `ws://${wshost}/ws`;
    let isMounted = false;
    let reconnectTimer = null;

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
          runtime.cmdTranslator.refreshControlRegister();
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
          const eventBytes = new Uint8Array(event.data);
          const evtType = eventBytes[0];
          if (evtType === 0xcf) {
            runtime.cmdTranslator.parseCommandEvent(eventBytes);
          } else if (evtType === 0xab) {
            const packets = parseEventBuffer(eventBytes, indx.current);
            indx.current += BigInt(packets.length);

            for (const msg of packets) {
              runtime.packets.push(msg);
              runtime.session.onPacketArrive(msg);
            }
            onPacketsChanged();
          } else {
            console.error("Unknown package received, type:", evtType);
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
  }, [runtime]);

  return {
    connectionState,
    sendCommand,
  };
}
