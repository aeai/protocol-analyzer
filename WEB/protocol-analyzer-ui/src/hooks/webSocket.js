import { useEffect, useMemo, useRef, useState } from "preact/hooks";

export function useWebSocket(url) {
    const wsRef = useRef(null);
    const [connectionState, setConnectionState] = useState("connecting");
    const [messages, setMessages] = useState([]);
    useEffect(() => {
      console.log(import.meta.env.MODE);
      const wshost = import.meta.env.MODE == "development" ? "192.168.40.154" : location.host;
      let url = `ws://${wshost}/ws`;
      
      function connect() {
        let isMounted = true;
        let reconnectTimer = null;
        setConnectionState("connecting");
        try {
            const ws = new WebSocket(url);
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
                console.log("WS message:", event.data);
                setMessages((prev) => [{
                    id : "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
                    time : 0,
                    channel : 0,
                    protocol : "UART",
                    raw: event.data},...prev
                ]);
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