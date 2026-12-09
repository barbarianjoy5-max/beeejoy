import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9222;
const BRAIN_DIR = "C:\\Users\\joy\\.gemini\\antigravity\\brain\\de5c155e-18ca-4154-b7d4-059460203bb0";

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

async function captureViewport(width, height, filename) {
  console.log(`Starting Chrome for ${width}x${height}...`);
  const chrome = spawn(CHROME_PATH, [
    `--remote-debugging-port=${PORT}`,
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--window-size=${width},${height}`,
    "http://localhost:3000"
  ]);

  await sleep(4000);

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

    await send("Page.enable");
    await send("Runtime.enable");

    // Give time for Next.js hydration and image fetch
    await sleep(4000);

    const evalData = await send("Runtime.evaluate", {
      expression: `(() => {
        const img = document.querySelector('img[src*="hero-media"]');
        if (!img) return { found: false };
        const rect = img.getBoundingClientRect();
        const cs = window.getComputedStyle(img);
        const pCs = window.getComputedStyle(img.parentElement);
        return {
          found: true,
          complete: img.complete,
          naturalW: img.naturalWidth,
          naturalH: img.naturalHeight,
          rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
          display: cs.display,
          opacity: cs.opacity,
          visibility: cs.visibility,
          containerZIndex: pCs.zIndex,
          containerClass: img.parentElement.className
        };
      })()`,
      returnByValue: true
    });

    console.log(`[${width}x${height}] Status:`, JSON.stringify(evalData.result?.result?.value, null, 2));

    const shot = await send("Page.captureScreenshot", { format: "png" });
    if (shot.result?.data) {
      const buf = Buffer.from(shot.result.data, "base64");
      const outPath = path.join(BRAIN_DIR, filename);
      fs.writeFileSync(outPath, buf);
      console.log(`Saved screenshot to ${outPath} (${buf.length} bytes)`);
    }

    ws.close();
  } finally {
    chrome.kill();
  }
}

async function run() {
  await captureViewport(1440, 900, "hero-gif-desktop-1440.png");
  await sleep(1000);
  await captureViewport(1366, 768, "hero-gif-laptop-1366.png");
  await sleep(1000);
  await captureViewport(390, 844, "hero-gif-mobile-390.png");
}

run();
