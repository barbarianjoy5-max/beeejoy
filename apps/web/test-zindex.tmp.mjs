import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";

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

  await sleep(3500);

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

    // Wait 5 seconds for page to fully load and hero media to mount
    await sleep(5000);

    // Experiment A: Check current state
    const resA = await send("Runtime.evaluate", {
      expression: `(() => {
        const img = document.querySelector('img[src*="hero-media"]');
        if (!img) return "NO_IMG_YET";
        const div = img.parentElement;
        return {
          imgSrc: img.src,
          imgComplete: img.complete,
          imgNaturalW: img.naturalWidth,
          imgNaturalH: img.naturalHeight,
          divClasses: div.className,
          divZIndex: window.getComputedStyle(div).zIndex
        };
      })()`,
      returnByValue: true
    });
    console.log("State before style change:", JSON.stringify(resA.result?.result?.value, null, 2));

    // Experiment B: Remove -z-10 and set z-index: 0 or 1 on the container
    const resB = await send("Runtime.evaluate", {
      expression: `(() => {
        const img = document.querySelector('img[src*="hero-media"]');
        if (!img) return "NO_IMG";
        const div = img.parentElement;
        div.classList.remove('-z-10');
        div.style.zIndex = '1';
        return {
          newZIndex: window.getComputedStyle(div).zIndex
        };
      })()`,
      returnByValue: true
    });
    console.log("After setting zIndex: 1:", JSON.stringify(resB.result?.result?.value, null, 2));

    // Capture screenshot with z-index: 1
    const shot = await send("Page.captureScreenshot", { format: "png" });
    if (shot.result?.data) {
      const buf = Buffer.from(shot.result.data, "base64");
      fs.writeFileSync("shot-zindex-1.png", buf);
      console.log("Screenshot written to shot-zindex-1.png, size:", buf.length);
    }

    ws.close();
  } finally {
    chrome.kill();
  }
}

run();
