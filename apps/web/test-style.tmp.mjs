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
  console.log("Starting Chrome...");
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

    // Wait for hero-media to fetch and mount
    await sleep(2500);

    // Test 1: Check image natural dimensions
    const res1 = await send("Runtime.evaluate", {
      expression: `(() => {
        const img = document.querySelector('img[src*="hero-media"]');
        return {
          found: !!img,
          complete: img ? img.complete : false,
          naturalWidth: img ? img.naturalWidth : 0,
          naturalHeight: img ? img.naturalHeight : 0,
          src: img ? img.src : null
        };
      })()`,
      returnByValue: true
    });
    console.log("Image status:", JSON.stringify(res1.result?.value, null, 2));

    // Test 2: Apply isolation: isolate on section and test elementAtPoint
    const res2 = await send("Runtime.evaluate", {
      expression: `(() => {
        const section = document.querySelector('section');
        section.style.isolation = 'isolate';
        const img = document.querySelector('img[src*="hero-media"]');
        const r = img.getBoundingClientRect();
        const el = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
        return {
          elementAtPoint: el ? el.tagName + '.' + el.className : null
        };
      })()`,
      returnByValue: true
    });
    console.log("With isolation: isolate, elementAtPoint is:", JSON.stringify(res2.result?.value, null, 2));

    // Capture screenshot with isolation: isolate
    const shot = await send("Page.captureScreenshot", { format: "png" });
    if (shot.result?.data) {
      const buf = Buffer.from(shot.result.data, "base64");
      fs.writeFileSync("shot-with-isolate.png", buf);
      console.log("Screenshot written to shot-with-isolate.png, bytes:", buf.length);
    }

    ws.close();
  } catch (err) {
    console.error("Error:", err);
  } finally {
    chrome.kill();
  }
}

run();
