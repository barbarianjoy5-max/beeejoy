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

    await sleep(2000);

    const testImgRes = await send("Runtime.evaluate", {
      expression: `(async () => {
        const testUrl = "https://js5krty8.ap-southeast.insforge.app/api/storage/buckets/public-assets/objects/hero-media%2Fhero-media-1795190976980.gif";
        
        // 1. Test fetch
        let fetchStatus = null;
        let fetchError = null;
        try {
          const res = await fetch(testUrl, { method: "HEAD" });
          fetchStatus = res.status;
        } catch (e) {
          fetchError = e.message;
        }

        // 2. Test Image element
        const imgResult = await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ event: 'onload', width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = (e) => resolve({ event: 'onerror', error: e });
          img.src = testUrl;
        });

        // 3. Test what hero-media API returned on the page
        const apiRes = await fetch("/api/site/hero-media").then(r => r.json());

        return { fetchStatus, fetchError, imgResult, apiRes };
      })()`,
      awaitPromise: true,
      returnByValue: true
    });

    console.log("IN-BROWSER IMAGE TEST:", JSON.stringify(testImgRes.result?.result?.value, null, 2));

    ws.close();
  } finally {
    chrome.kill();
  }
}

run();
