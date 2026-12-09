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
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
}

async function main() {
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

  await sleep(3000);

  try {
    const targets = await getJson("/json");
    console.log("Targets:", targets.length);
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget) {
      console.error("No page target found");
      return;
    }

    const wsUrl = pageTarget.webSocketDebuggerUrl;
    console.log("Connecting to WebSocket:", wsUrl);

    // We can use native WebSocket in Node 22
    const ws = new WebSocket(wsUrl);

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

    await new Promise((res) => (ws.onopen = res));
    console.log("WebSocket open");

    await send("Page.enable");
    await send("DOM.enable");
    await send("CSS.enable");

    // Wait a couple seconds for React hydration and useEffect to fetch hero-media
    await sleep(3000);

    // Evaluate script to inspect DOM
    const evalRes = await send("Runtime.evaluate", {
      expression: `(() => {
        const img = document.querySelector('img[src*="hero-media"]');
        const heroSection = document.querySelector('section');
        const heroMediaDiv = img ? img.closest('div') : null;
        
        let imgRect = null;
        let imgComputed = null;
        let divComputed = null;
        let sectionComputed = null;
        
        if (img) {
          const r = img.getBoundingClientRect();
          imgRect = { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom, right: r.right };
          const cs = window.getComputedStyle(img);
          imgComputed = { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, zIndex: cs.zIndex };
        }
        
        if (heroMediaDiv) {
          const cs = window.getComputedStyle(heroMediaDiv);
          divComputed = {
            position: cs.position,
            zIndex: cs.zIndex,
            display: cs.display,
            visibility: cs.visibility,
            opacity: cs.opacity,
            top: cs.top,
            bottom: cs.bottom,
            left: cs.left,
            right: cs.right,
            transform: cs.transform
          };
        }

        if (heroSection) {
          const cs = window.getComputedStyle(heroSection);
          sectionComputed = {
            position: cs.position,
            zIndex: cs.zIndex,
            overflow: cs.overflow,
            isolation: cs.isolation
          };
        }

        // ElementFromPoint at the center of the image
        let elementAtPoint = null;
        if (imgRect && imgRect.width > 0) {
          const cx = imgRect.left + imgRect.width / 2;
          const cy = imgRect.top + imgRect.height / 2;
          const el = document.elementFromPoint(cx, cy);
          elementAtPoint = el ? { tagName: el.tagName, className: el.className, id: el.id } : null;
        }

        return {
          foundImg: !!img,
          imgSrc: img ? img.src : null,
          imgRect,
          imgComputed,
          divComputed,
          sectionComputed,
          elementAtPoint,
          bodyBackground: window.getComputedStyle(document.body).backgroundColor
        };
      })()`,
      returnByValue: true
    });

    console.log("DOM INSPECTION RESULT:\n", JSON.stringify(evalRes, null, 2));

    // Capture screenshot
    const shot = await send("Page.captureScreenshot", { format: "png" });
    if (shot.result?.data) {
      const buf = Buffer.from(shot.result.data, "base64");
      fs.writeFileSync("test-cdp-shot.png", buf);
      console.log("Screenshot written to test-cdp-shot.png, size:", buf.length);
    }

    ws.close();
  } catch (err) {
    console.error("Error:", err);
  } finally {
    chrome.kill();
  }
}

main();
