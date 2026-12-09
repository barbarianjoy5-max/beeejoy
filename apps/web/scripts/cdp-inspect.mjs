// Temporary CDP QA helper: inspect hero media DOM on localhost:3000 via headless Edge.
const CDP_HTTP = "http://localhost:9222";
const WIDTH = Number(process.env.QA_WIDTH || 1440);
const HEIGHT = Number(process.env.QA_HEIGHT || 900);

async function getPageTarget() {
  const res = await fetch(`${CDP_HTTP}/json`);
  const targets = await res.json();
  let page = targets.find((t) => t.type === "page");
  if (!page) {
    const created = await fetch(`${CDP_HTTP}/json/new?about:blank`, { method: "PUT" });
    page = await created.json();
  }
  return page;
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
  const page = await getPageTarget();
  const client = await connect(page.webSocketDebuggerUrl);
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: WIDTH < 768,
  });
  await client.send("Page.navigate", { url: "http://localhost:3000" });
  await new Promise((r) => setTimeout(r, 7000));

  const evalJs = async (expr) => {
    const r = await client.send("Runtime.evaluate", {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  const info = await evalJs(`(() => {
    const section = document.querySelector('section');
    const imgs = Array.from(document.querySelectorAll('img')).map(i => ({
      src: (i.currentSrc || i.src || '').slice(0, 120),
      alt: i.alt,
      rect: i.getBoundingClientRect().toJSON(),
      natural: [i.naturalWidth, i.naturalHeight],
      complete: i.complete,
      cls: i.className,
    }));
    const videos = Array.from(document.querySelectorAll('video')).map(v => ({
      src: (v.currentSrc || (v.querySelector('source')?.src || '')).slice(0, 120),
      rect: v.getBoundingClientRect().toJSON(),
    }));
    return {
      title: document.title,
      viewport: [window.innerWidth, window.innerHeight],
      sectionRect: section ? section.getBoundingClientRect().toJSON() : null,
      imgs,
      videos,
    };
  })()`);

  const api = await evalJs(`fetch('/api/site/hero-media').then(r => r.json())`);

  const shot = await client.send("Page.captureScreenshot", { format: "png" });
  const fs = await import("node:fs");
  fs.writeFileSync(`qa-assets/hero-${WIDTH}x${HEIGHT}.png`, Buffer.from(shot.data, "base64"));

  console.log(JSON.stringify({ ...info, heroMediaApi: api }, null, 2));
  client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
