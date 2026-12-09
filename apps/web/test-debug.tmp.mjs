import { spawn } from "node:child_process";
import http from "node:http";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9222;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getJson(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${PORT}${path}`, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve(JSON.parse(data)));
    }).on("error", reject);
  });
}

async function run() {
  const chrome = spawn(CHROME_PATH, [
    `--remote-debugging-port=${PORT}`,
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=1440,900",
    "http://localhost:3000"
  ]);

  await sleep(3000);

  try {
    const targets = await getJson("/json");
    const pageTarget = targets.find((t) => t.type === "page");
    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((res) => (ws.onopen = res));

    let msgId = 1;
    const callbacks = new Map();
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && callbacks.has(msg.id)) {
        callbacks.get(msg.id)(msg);
        callbacks.delete(msg.id);
      }
    };

    function send(method, params = {}) {
      return new Promise((resolve) => {
        const id = msgId++;
        callbacks.set(id, resolve);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send("Runtime.enable");
    await send("Network.enable");

    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      if (m.method === "Network.requestWillBeSent") {
        const url = m.params.request.url;
        if (url.includes("hero") || url.includes("media") || url.includes("api")) {
          console.log("NET REQ:", m.params.request.method, url);
        }
      }
      if (m.method === "Network.responseReceived") {
        const url = m.params.response.url;
        if (url.includes("hero") || url.includes("media") || url.includes("api")) {
          console.log("NET RES:", m.params.response.status, url);
        }
      }
      if (m.method === "Runtime.consoleAPICalled") {
        console.log("CONSOLE:", m.params.type, m.params.args.map((a) => a.value || a.description).join(" "));
      }
      if (m.method === "Runtime.exceptionThrown") {
        console.log("EXCEPTION:", JSON.stringify(m.params.exceptionDetails));
      }
    });

    // Reload page to capture all network from start
    await send("Page.enable");
    await send("Page.reload");

    await sleep(4000);

    const r = await send("Runtime.evaluate", {
      expression: `(() => {
        const section = document.querySelector('section');
        return {
          sectionHTML: section ? section.innerHTML : null,
          allImgs: Array.from(document.querySelectorAll('img')).map(i => ({ src: i.src, className: i.className })),
          allVideos: Array.from(document.querySelectorAll('video')).map(v => ({ src: v.src, key: v.key }))
        };
      })()`,
      returnByValue: true
    });

    console.log("AFTER RELOAD RESULT:\n", JSON.stringify(r.result?.result?.value, null, 2));

    ws.close();
  } finally {
    chrome.kill();
  }
}

run();
