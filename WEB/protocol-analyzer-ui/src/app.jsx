import { useEffect, useState } from "preact/hooks";
import preactLogo from "./assets/preact.svg";
import viteLogo from "/vite.svg";
import "./app.css";

export function App() {
  const [ws, setWs] = useState(null);
  const [count, setCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState([]);
  useEffect(() => {
    console.log(import.meta.env.MODE);
    const wshost =
      import.meta.env.MODE == "development" ? "192.168.40.154" : location.host;
    const socket = new WebSocket(`ws://${wshost}/ws`);

    socket.onopen = () => {
      console.log("WS connected");
      setConnected(true);
    };

    socket.onmessage = (event) => {
      console.log("WS message:", event.data);
      setMessages((prev) => [...prev, event.data]);
    };

    socket.onclose = () => {
      console.log("WS disconnected");
      setConnected(false);
    };

    socket.onerror = (err) => {
      console.error("WS error:", err);
    };

    setWs(socket);

    return () => {
      socket.close();
    };
  }, []);

  const sendEcho = () => {
    if (ws && connected) {
      ws.send("hello from preact");
    }
  };

  return (
    <>
      <div>
        <a href="https://vite.dev" target="_blank">
          <img src={viteLogo} class="logo" alt="Vite logo" />
        </a>
        <a href="https://preactjs.com" target="_blank">
          <img src={preactLogo} class="logo preact" alt="Preact logo" />
        </a>
      </div>
      <div class="card">
        <p>WebSocket status: {connected ? "Connected" : "Disconnected"}</p>
        <button onClick={sendEcho} disabled={!connected}>
          Send echo test
        </button>
      </div>

      <div class="card">
        <h2>Received messages</h2>
        {messages.length === 0 ? (
          <p>No messages yet.</p>
        ) : (
          <ul>
            {messages.map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        )}
      </div>
      <h1>Vite + Preact</h1>
      <div class="card">
        <button onClick={() => setCount((count) => count + 1)}>
          count is {count}
        </button>
        <p>
          Edit <code>src/app.jsx</code> and save to test HMR
        </p>
      </div>
      <p>
        Check out{" "}
        <a
          href="https://preactjs.com/guide/v10/getting-started#create-a-vite-powered-preact-app"
          target="_blank"
        >
          create-preact
        </a>
        , the official Preact + Vite starter
      </p>
      <p class="read-the-docs">Yooho i edited this or thisff</p>
    </>
  );
}
