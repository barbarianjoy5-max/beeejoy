// Local media-playback harness: serves the real hero assets with correct MIME +
// byte-range support, and collects <video> diagnostics reported by each browser.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "apps", "web", "tmp-hero-assets");
const PORT = Number(process.env.PROBE_PORT || 8901);
const resultsPath = path.join(__dirname, `results-${PORT}.jsonl`);
fs.mkdirSync(path.dirname(resultsPath), { recursive: true });

const FILES = {
  "/video.webm": { file: path.join(ROOT, "hero.webm"), type: "video/webm" },
  "/video.mp4": { file: path.join(ROOT, "hero.mp4"), type: "video/mp4" },
  // Same WebM bytes, but the server announces video/mp4. Reproduces what the
  // production markup asserts when it declares the single uploaded URL as MP4.
  "/webm-labelled-mp4": { file: path.join(ROOT, "hero.webm"), type: "video/mp4" },
  "/mp4-labelled-webm": { file: path.join(ROOT, "hero.mp4"), type: "video/webm" },
};

const BASE = "https://js5krty8.ap-southeast.insforge.app/api/storage/buckets/public-assets/objects";
const PROD_MP4 = `${BASE}/animations%2Fhero-animation-1793915475948.mp4`;
const PROD_WEBM = `${BASE}/animations%2Fhero-animation-1793915521928.webm`;

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>hero media probe</title>
<style>body{background:#09090b;color:#fff;font:12px/1.4 monospace}video{width:160px;height:120px;background:#111;display:inline-block;margin:4px}</style>
</head><body>
<div id="cases"></div>
<pre id="out" style="white-space:pre-wrap;font-size:11px;color:#8f8"></pre>
<script>
const DELAY = Number((location.search.match(/delay=(\d+)/)||[])[1] || 6000);
const CASES = [
  { id: "webm-src-only",        html: '<video id="v0" muted></video>',                          setup: v => { v.src = "/video.webm"; } },
  { id: "mp4-src-only",         html: '<video id="v1" muted></video>',                          setup: v => { v.src = "/video.mp4"; } },
  { id: "mp4-type-then-webm",   html: '<video id="v2" muted></video>',                          setup: v => { v.innerHTML = '<source src="/video.mp4" type="video/mp4"><source src="/video.webm" type="video/webm">'; v.load(); } },
  { id: "webm-type-then-mp4",   html: '<video id="v3" muted></video>',                          setup: v => { v.innerHTML = '<source src="/video.webm" type="video/webm"><source src="/video.mp4" type="video/mp4">'; v.load(); } },
  { id: "webm-autoplay-loop",   html: '<video id="v4" muted autoplay loop playsinline></video>', setup: v => { v.src = "/video.webm"; } },
  { id: "mp4-autoplay-loop",    html: '<video id="v5" muted autoplay loop playsinline></video>',  setup: v => { v.src = "/video.mp4"; } },
  // --- production pattern: ONE url, TWO <source> tags, mp4 declared first ---
  { id: "PROD-PATTERN webm file, mp4 source first", html: '<video id="v6" muted autoplay loop playsinline></video>',
    setup: v => { v.innerHTML = '<source src="/webm-labelled-mp4" type="video/mp4"><source src="/webm-labelled-mp4" type="video/webm">'; v.load(); } },
  { id: "webm body, no server MIME help (src only)", html: '<video id="v7" muted autoplay loop playsinline></video>',
    setup: v => { v.src = "/webm-labelled-mp4"; } },
  { id: "webm body, webm source declared", html: '<video id="v8" muted autoplay loop playsinline></video>',
    setup: v => { v.innerHTML = '<source src="/webm-labelled-mp4" type="video/webm">'; v.load(); } },
  { id: "mp4 body, webm source first", html: '<video id="v9" muted autoplay loop playsinline></video>',
    setup: v => { v.innerHTML = '<source src="/mp4-labelled-webm" type="video/webm"><source src="/mp4-labelled-webm" type="video/mp4">'; v.load(); } },
];

const box = document.getElementById("cases");
const states = [];
for (const c of CASES) {
  const wrap = document.createElement("div");
  wrap.innerHTML = c.html;
  box.appendChild(wrap);
  const v = wrap.querySelector("video");
  c.setup(v);
  const st = { id: c.id, t0: performance.now(), events: [], playError: null, netErr: null };
  states.push(st);
  for (const ev of ["loadedmetadata", "loadeddata", "canplay", "playing", "timeupdate", "pause", "error", "stalled", "waiting", "ended"]) {
    v.addEventListener(ev, () => st.events.push(ev + "@" + Math.round(performance.now() - st.t0)));
  }
  v.addEventListener("error", () => { st.netErr = v.error ? { code: v.error.code, name: v.error.name, message: v.error.message } : "no-error-object"; });
  const p = v.play();
  if (p && p.catch) p.catch(e => { st.playError = String(e && (e.name + ": " + e.message) || e); });
}

function snap(v) {
  const r = {};
  for (const e of performance.getEntriesByType("resource")) {
    if (e.name.includes("video.")) { r.transferred = Math.round(e.transferSize || 0); r.encoded = Math.round(e.encodedBodySize || 0); r.decoded = Math.round(e.decodedBodySize || 0); }
  }
  return {
    tag: v.tagName,
    currentSrc: v.currentSrc,
    networkState: v.networkState,
    readyState: v.readyState,
    videoWidth: v.videoWidth,
    videoHeight: v.videoHeight,
    duration: v.duration,
    currentTime: Number(v.currentTime.toFixed(3)),
    paused: v.paused,
    err: v.error ? { code: v.error.code, name: v.error.name } : null,
    bytesReported: r.transferred ?? null,
  };
}

const videos = [...document.querySelectorAll("video")];
const snapA = videos.map(snap);
setTimeout(() => {
  const snapB = videos.map(snap);
  const payload = {
    harness: "v2-mislabel",
    ua: navigator.userAgent,
    canPlay: {
      "video/webm": v0.canPlayType("video/webm"),
      "video/webm;codecs=vp9": v0.canPlayType('video/webm;codecs="vp9"'),
      "video/webm;codecs=vp8": v0.canPlayType('video/webm;codecs="vp8"'),
      "video/mp4": v0.canPlayType("video/mp4"),
      'video/mp4;codecs="avc1.640020"': v0.canPlayType('video/mp4;codecs="avc1.640020"'),
    },
    cases: states.map((st, i) => ({
      id: st.id,
      events: st.events,
      playError: st.playError,
      mediaErrorOnLoad: st.netErr,
      first: snapA[i],
      later: snapB[i],
      advancedMs: Number((snapB[i].currentTime - snapA[i].currentTime).toFixed(3)),
    })),
  };
  fetch("/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
    .then(() => { document.title = "REPORTED"; document.body.setAttribute("data-done", "1"); })
    .catch(e => { document.title = "REPORT-FAILED"; });
  document.getElementById("out").textContent = JSON.stringify(payload, null, 1);
}, DELAY);
<\/script></body></html>`;

const REMOTE_PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>hero remote probe</title>
<style>body{background:#09090b;color:#fff;font:12px/1.4 monospace}video{width:180px;height:144px;background:#111;display:inline-block;margin:4px}</style>
</head><body>
<div id="cases"></div><pre id="out" style="white-space:pre-wrap;font-size:11px;color:#8f8"></pre>
<script>
const DELAY = Number((location.search.match(/delay=(\\d+)/)||[])[1] || 25000);
const MP4 = "${PROD_MP4}";
const WEBM = "${PROD_WEBM}";
const CASES = [
  { id: "PROD-MP4 src-only", src: MP4 },
  { id: "PROD-WEBM src-only", src: WEBM },
  { id: "PROD-MP4 dual-source mp4-first (live markup)", src: MP4, dual: true },
  { id: "PROD-WEBM dual-source mp4-first (historic markup)", src: WEBM, dual: true },
  { id: "PROD-WEBM single source type=webm", src: WEBM, single: true },
];
const box = document.getElementById("cases");
const states = [];
for (const c of CASES) {
  const w = document.createElement("div");
  w.innerHTML = '<video muted autoplay loop playsinline preload="auto"></video>';
  box.appendChild(w);
  const v = w.querySelector("video");
  if (c.dual) {
    v.innerHTML = '<source src="' + c.src + '" type="video/mp4"><source src="' + c.src + '" type="video/webm">';
    v.load();
  } else if (c.single) {
    v.innerHTML = '<source src="' + c.src + '" type="video/webm">';
    v.load();
  } else { v.src = c.src; }
  const st = { id: c.id, t0: performance.now(), events: [], playError: null, netErr: null, firstFrameMs: null };
  states.push(st);
  for (const ev of ["loadedmetadata","loadeddata","canplay","playing","timeupdate","pause","error","stalled","waiting","ended"]) {
    v.addEventListener(ev, () => { const tag = ev + "@" + Math.round(performance.now() - st.t0); if (!st.events.includes(tag)) st.events.push(tag); });
  }
  v.addEventListener("error", () => { st.netErr = v.error ? { code: v.error.code, message: v.error.message } : "no-error-object"; });
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => { st.firstFrameMs = Math.round(performance.now() - st.t0); });
  const p = v.play();
  if (p && p.catch) p.catch(e => { st.playError = String((e && e.name) + ": " + (e && e.message)); });
}
function snap(v) {
  const u = v.currentSrc || v.src || "";
  let transferred = 0, encoded = 0, entries = 0;
  for (const e of performance.getEntriesByType("resource")) {
    if (e.name === u) { transferred += (e.transferSize || 0); encoded += (e.encodedBodySize || 0); entries++; }
  }
  return { currentSrc: u.replace(/.*\\/(animations[^?]*)/, "$1").slice(0, 60), networkState: v.networkState,
    readyState: v.readyState, videoWidth: v.videoWidth, videoHeight: v.videoHeight, duration: v.duration,
    currentTime: Number(v.currentTime.toFixed(3)), paused: v.paused,
    err: v.error ? { code: v.error.code, name: v.error.name } : null,
    xferKB: Math.round(transferred / 1024), encKB: Math.round(encoded / 1024), resEntries: entries };
}
const videos = [...document.querySelectorAll("video")];
const snapA = videos.map(snap);
setTimeout(() => {
  const snapB = videos.map(snap);
  const payload = {
    harness: "v3-remote",
    ua: navigator.userAgent,
    canPlay: { "video/webm": videos[0].canPlayType("video/webm"), "video/mp4": videos[0].canPlayType("video/mp4") },
    cases: states.map((st, i) => ({ id: st.id, events: st.events, playError: st.playError,
      mediaErrorOnLoad: st.netErr, firstFrameMs: st.firstFrameMs, first: snapA[i], later: snapB[i],
      bytes: { from: snapA[i].xferKB, to: snapB[i].xferKB, entries: snapB[i].resEntries },
      advancedMs: Number((snapB[i].currentTime - snapA[i].currentTime).toFixed(3)) })),
  };
  document.getElementById("out").textContent = JSON.stringify(payload, null, 1);
  document.body.setAttribute("data-done", "1");
  fetch("/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
    .then(() => { document.title = "REPORTED"; }).catch(() => { document.title = "REPORT-FAILED"; });
}, DELAY);
<\/script></body></html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || "").split("?")[0];
  if (url === "/remote") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(REMOTE_PAGE);
    return;
  }
  if (url === "/" || url === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(PAGE);
    return;
  }
  if (url === "/report" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      fs.appendFileSync(resultsPath, body + "\n");
      console.log("\n########## REPORT RECEIVED ##########");
      try {
        const j = JSON.parse(body);
        console.log("HARNESS:", j.harness);
        console.log("UA:", j.ua);
        console.log("canPlayType:", JSON.stringify(j.canPlay));
        for (const c of j.cases) {
          console.log(`\n--- ${c.id} ---`);
          console.log("  events:", (c.events || []).filter((e) => !e.startsWith("timeupdate")).join(", ") || "(none)");
          console.log("  play() rejection:", c.playError);
          console.log("  media element error:", JSON.stringify(c.mediaErrorOnLoad));
          console.log("  first:", JSON.stringify(c.first));
          console.log("  later:", JSON.stringify(c.later));
          console.log("  bytes fetched:", JSON.stringify(c.bytes));
          console.log("  >>> currentTime advanced by:", c.advancedMs, "ms");
        }
      } catch (e) { console.log("parse fail", e.message, body.slice(0, 400)); }
      res.writeHead(204);
      res.end();
    });
    return;
  }
  const spec = FILES[url];
  if (!spec) { res.writeHead(404); res.end("not found"); return; }
  const stat = fs.statSync(spec.file);
  const range = req.headers.range;
  const headers = {
    "content-type": spec.type,
    "accept-ranges": "bytes",
    "cache-control": "no-store",
    "content-length": String(stat.size),
  };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      res.writeHead(206, {
        "content-type": spec.type,
        "accept-ranges": "bytes",
        "cache-control": "no-store",
        "content-length": String(end - start + 1),
        "content-range": `bytes ${start}-${end}/${stat.size}`,
      });
      fs.createReadStream(spec.file, { start, end }).pipe(res);
      return;
    }
  }
  res.writeHead(200, headers);
  fs.createReadStream(spec.file).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => console.log("harness on http://127.0.0.1:" + PORT));
