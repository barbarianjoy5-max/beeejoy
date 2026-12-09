// Temporary CDP eval: report hero-section media DOM state.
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
      cls: i.className,
    })) : [];
    const heroVideos = section ? Array.from(section.querySelectorAll('video')).map(v => ({
      src: (v.currentSrc || (v.querySelector('source')?.src || '')).slice(0, 140),
      rect: v.getBoundingClientRect().toJSON(),
    })) : [];
    const heroMediaDiv = section ? Array.from(section.querySelectorAll('div')).find(d => d.querySelector('img[src*="hero-media"]') || d.querySelector('video[src*="hero-media"]')) : null;
    return {
      viewport: [window.innerWidth, window.innerHeight],
      sectionRect: section ? section.getBoundingClientRect().toJSON() : null,
      heroImgs,
      heroVideos,
      heroMediaDivRect: heroMediaDiv ? heroMediaDiv.getBoundingClientRect().toJSON() : null,
      heroMediaDivCls: heroMediaDiv ? heroMediaDiv.className : null,
    };
  })()`);

  console.log(JSON.stringify(out, null, 2));
  client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
