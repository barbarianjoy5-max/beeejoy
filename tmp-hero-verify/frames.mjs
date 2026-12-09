// Decodes real frames from the hero assets with the browser's own decoder and
// upload PNG snapshots + pixel statistics so the black-background / blend
// question can be answered from actual frames instead of assumption.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "apps", "web", "tmp-hero-assets");
const PORT = Number(process.env.PROBE_PORT || 8914);
const FILES = {
  "/video.mp4": { file: path.join(ROOT, "hero.mp4"), type: "video/mp4" },
  "/video.webm": { file: path.join(ROOT, "hero.webm"), type: "video/webm" },
};

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>frame probe</title></head>
<body style="background:#111;color:#eee;font:12px monospace">
<div id="log"></div><canvas id="c" width="301" height="240" style="border:1px solid #333;margin:2px"></canvas>
<script>
const TIMES = [0.5, 3, 7, 11, 15, 19, 23, 27];
const SRC = new URLSearchParams(location.search).get("src") || "/video.mp4";
const v = document.createElement("video");
v.muted = true; v.preload = "auto"; v.src = SRC;
document.body.appendChild(v);
const ctx = document.getElementById("c").getContext("2d", { willReadFrequently: true });
const log = (m) => { document.getElementById("log").textContent += m + "\\n"; };

function stats(w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const px = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i+1], d[i+2], d[i+3]]; };
  let dark = 0, bright = 0, sum = 0, max = 0, alphaMin = 255, n = 0;
  let gold = 0, chroma = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i+1], b = d[i+2];
    const lum = 0.2126*r + 0.7152*g + 0.0722*b;
    sum += lum; if (lum > max) max = lum; if (lum < 12) dark++; if (lum > 140) bright++;
    if (r > 90 && r > b + 40 && g > 45 && g < r) gold++;
    const mx = Math.max(r,g,b), mn = Math.min(r,g,b); if (mx - mn > 24) chroma++;
    if (d[i+3] < alphaMin) alphaMin = d[i+3];
    n++;
  }
  return {
    corners: { tl: px(1,1), tr: px(w-2,1), bl: px(1,h-2), br: px(w-2,h-2), mid_top: px(w>>1,1), center: px(w>>1,h>>1) },
    pctNearBlack: +(100*dark/n).toFixed(1), pctBright: +(100*bright/n).toFixed(1),
    pctGoldish: +(100*gold/n).toFixed(1), pctChromatic: +(100*chroma/n).toFixed(1),
    meanLum: +(sum/n).toFixed(1), maxLum: Math.round(max), minAlpha: alphaMin
  };
}

v.addEventListener("loadedmetadata", async () => {
  log("src=" + SRC + "  " + v.videoWidth + "x" + v.videoHeight + "  dur=" + v.duration);
  const out = [];
  const scale = 300 / v.videoWidth;
  for (const t of TIMES) {
    await new Promise((res) => {
      v.currentTime = t;
      v.addEventListener("seeked", res, { once: true });
      setTimeout(res, 4000);
    });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 301, 240);
    ctx.drawImage(v, 0, 0, v.videoWidth, v.videoHeight, 0, 0, 301, 240);
    const s = stats(301, 240);
    s.t = t;
    out.push(s);
    log("t=" + t + " nearBlack=" + s.pctNearBlack + "% bright=" + s.pctBright + "% gold=" + s.pctGoldish + "% meanLum=" + s.meanLum + " maxLum=" + s.maxLum + " minAlpha=" + s.minAlpha);
    // upload the frame as PNG for human/AI inspection
    try {
      const blob = await new Promise((r) => document.getElementById("c").toBlob(r, "image/png"));
      await fetch("/frame?src=" + encodeURIComponent(SRC) + "&t=" + t, { method: "POST", body: blob });
    } catch (e) { log("png upload failed: " + e); }
  }
  await fetch("/framereport?src=" + encodeURIComponent(SRC), {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ src: SRC, size: [v.videoWidth, v.videoHeight], duration: v.duration, scale, frames: out })
  });
  document.getElementById("out") && (document.getElementById("out").textContent = JSON.stringify(out, null, 1));
  document.title = "FRAMES-DONE";
});
v.addEventListener("error", () => log("VIDEO ERROR " + JSON.stringify(v.error)));
<\/script></body></html>`;

http.createServer((req, res) => {
  const u = (req.url || "").split("?")[0];
  if (u === "/" ) { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(PAGE); return; }
  const spec = FILES[u];
  if (spec) {
    const stat = fs.statSync(spec.file);
    const range = req.headers.range;
    const m = range && /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      res.writeHead(206, { "content-type": spec.type, "accept-ranges": "bytes", "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${stat.size}` });
      fs.createReadStream(spec.file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { "content-type": spec.type, "accept-ranges": "bytes", "content-length": String(stat.size) });
      fs.createReadStream(spec.file).pipe(res);
    }
    return;
  }
  if (u === "/frame" && req.method === "POST") {
    const q = new URLSearchParams(req.url.split("?")[1] || "");
    const name = `frame-${(q.get("src") || "").replace(/[^a-z0-9]/gi, "_")}-t${q.get("t")}.png`;
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => { fs.writeFileSync(path.join(__dirname, name), Buffer.concat(chunks)); console.log("frame ->", name); res.writeHead(204); res.end(); });
    return;
  }
  if (u === "/framereport" && req.method === "POST") {
    let b = ""; req.on("data", (c) => (b += c));
    req.on("end", () => {
      console.log("\n===== FRAME STATS =====");
      try {
        const j = JSON.parse(b);
        console.log("src:", j.src, j.size.join("x"), "dur:", j.duration);
        for (const f of j.frames) {
          console.log(`t=${f.t} nearBlack=${f.pctNearBlack}% bright=${f.pctBright}% gold=${f.pctGoldish}% chroma=${f.pctChromatic}% mean=${f.meanLum} max=${f.maxLum} minAlpha=${f.minAlpha} corners=${JSON.stringify(f.corners)}`);
        }
      } catch (e) { console.log("raw:", b.slice(0, 500)); }
      res.writeHead(204); res.end();
    });
    return;
  }
  res.writeHead(404); res.end("no");
}).listen(PORT, "127.0.0.1", () => console.log("frame probe on http://127.0.0.1:" + PORT));
