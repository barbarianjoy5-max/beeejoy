// Temporary CDP eval: check hero media at mobile viewport.
const CDP_HTTP = "http://localhost:9223";

async function getPageWs() {
  const res = await fetch(`${CDP_HTTP}/json`);
  const targets = await res.json();
  const page = targets.find((t) => t.type === "page" && t.url.startsWith("http://localhost:3000"));
  if (!page) throw new Error("localhost page target not found");
  return page.webSocketDebuggerUrl;
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pending = new Map();
    ws.onopen = () => resolve({
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const msgId = ++id;
          pending.set(msgId, { res, rej });
          ws.send(JSON.stringify({ id: msgId, method, params }));
        });
      },
      close: () => ws.close(),
    });
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      }
    };
    ws.onerror = reject;
  });
}

async function main() {
  const wsUrl = await getPageWs();
  const client = await connect(wsUrl);
  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await new Promise((r) => setTimeout(r, 2500));

  const evalJs = async (expr) => {
    const r = await client.send("Runtime.evaluate", {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  const out = await evalJs(`(() => {
    const section = document.querySelector('section');
    const heroImgs = section ? Array.from(section.querySelectorAll('img')).map(i => ({
      src: (i.currentSrc || i.src || '').slice(0, 140),
      rect: i.getBoundingClientRect().toJSON(),
      natural: [i.naturalWidth, i.naturalHeight],
      complete: i.complete,
    })) : [];
    return {
      viewport: [window.innerWidth, window.innerHeight],
      sectionRect: section ? section.getBoundingClientRect().toJSON() : null,
      heroImgs,
    };
  })()`);

  const shot = await client.send("Page.captureScreenshot", { format: "png" });
  const fs = await import("node:fs");
  fs.writeFileSync("qa-assets/hero-mobile.png", Buffer.from(shot.data, "base64"));

  console.log(JSON.stringify(out, null, 2));
  client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
