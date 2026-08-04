import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import {
  AnalyzerRuntime,
  COMMAND_MSG,
  DATA_MSG,
  PING_MSG,
} from "../system/analyzerRuntime";
import { parseEventBuffer } from "./webSocketParser";

export function useWebSocket(
  runtime: AnalyzerRuntime,
  onPacketsChanged: () => void,
) {
  const wsRef = useRef(null);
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
    const WATCHDOG_TIMEOUT_MS = 12000;
    const WATCHDOG_CHECK_MS = 3000;
    let watchdogTimer = null;
    let lastActivity = 0;

    function connect() {
      setConnectionState("connecting");
      isMounted = true;
      try {
        const ws = new WebSocket(url);
        ws.binaryType = "arraybuffer";
        wsRef.current = ws;

        const stopWatchdog = () => {
          if (watchdogTimer) {
            clearInterval(watchdogTimer);
            watchdogTimer = null;
          }
        };

        ws.onopen = () => {
          if (!isMounted) return;
          setConnectionState("open");
          runtime.cmdTranslator.refreshControlRegister();
          runtime.cmdTranslator.QueryProbes();
          console.log("WS connected");

          lastActivity = Date.now();
          stopWatchdog();
          watchdogTimer = setInterval(() => {
            if (Date.now() - lastActivity > WATCHDOG_TIMEOUT_MS) {
              console.warn("WS watchdog timeout, closing dead socket");
              stopWatchdog();
              ws.close();
            }
          }, WATCHDOG_CHECK_MS);
        };

        ws.onclose = () => {
          if (!isMounted) return;
          stopWatchdog();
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
          lastActivity = Date.now();
          const eventBytes = new Uint8Array(event.data);
          const evtType = eventBytes[0];
          if (evtType === PING_MSG) {
            runtime.cmdTranslator.sendPong();
          } else if (evtType === COMMAND_MSG) {
            runtime.cmdTranslator.parseCommandEvent(eventBytes);
          } else if (evtType === DATA_MSG) {
            const packets = parseEventBuffer(
              eventBytes,
              runtime.session.startTimestamp,
            );
            runtime.session.startTimestamp = packets.time;
            runtime.session.onPacketsArrived(packets.events);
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
      if (watchdogTimer) clearInterval(watchdogTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [runtime]);

  return {
    connectionState,
    sendCommand,
  };
}
