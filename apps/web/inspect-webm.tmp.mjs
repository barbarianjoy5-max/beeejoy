// Enumerate animations objects + clean recursive EBML/WebM structure parser.
import { writeFileSync } from "node:fs";

const BASE = "https://js5krty8.ap-southeast.insforge.app/api/storage/buckets/public-assets";
const HDRS = { Authorization: "Bearer ik_a9d29280b2f290ca4a5a39f540c254f3" };

const r = await fetch(`${BASE}/objects?prefix=animations`, { headers: HDRS });
const j = await r.json();
console.log("=== raw list response ===");
console.log(JSON.stringify(j, null, 2).slice(0, 4000));

const items = j.data ?? j.objects ?? j;
const list = Array.isArray(items) ? items : [];
const webm = list.find((it) => (it.mimeType || "").includes("webm"));
if (!webm) { console.log("NO WEBM FOUND in listing shape"); process.exit(0); }
console.log("\nwebm entry:", JSON.stringify(webm));

const key = webm.name ?? webm.path ?? webm.key ?? webm.objectKey;
const dl = await fetch(`${BASE}/objects/${encodeURIComponent(key)}`, { headers: HDRS });
console.log("download:", dl.status, dl.headers.get("content-type"), dl.headers.get("content-length"), "accept-ranges:", dl.headers.get("accept-ranges"));
const buf = Buffer.from(await dl.arrayBuffer());
writeFileSync("tmp-hero-assets/hero.webm", buf);
console.log("webm bytes:", buf.length, "-> saved tmp-hero-assets/hero.webm");
console.log("first 16 hex:", buf.subarray(0, 16).toString("hex"));

// ------------------------- EBML -------------------------
const MASTER = new Map([
  [0x1a45dfa3, "EBML"], [0x1853b62c, "Segment"], [0x1549a966, "Info"],
  [0x1654ae6b, "Tracks"], [0x1e1a45d0, "TrackEntry"], [0x174b6b, "SeekHead"],
  [0x114d9b74, "Seek"], [0x1c53bb6b, "Cluster"], [0xa3, "BlockGroup"],
  [0x5d, "Video"], [0x74, "Audio"], [0x55b0, "Colour"], [0x73, "TrackTimecode"],
  [0x2ad7b1, "OutputPixelMeta"], [0x1f43b675, "Unknown1f43b675"],
]);
const NAMES = new Map([
  [0x4282, "DocType"], [0x4287, "DocTypeReadVersion"], [0x4285, "DocTypeVersion"],
  [0x42f2, "EBMLReadVersion"], [0x42f3, "EBMLMaxIDLength"], [0x42f4, "EBMLMaxSizeLength"],
  [0x42fa, "EBMLVersion"], [0x4d80, "MuxingApp"], [0x5741, "WritingApp"],
  [0x44ba, "SegmentUID"], [0x4461, "SegmentFilename"], [0x4444, "SegmentFamily"],
  [0x4489, "Duration"], [0x2ad7b1, "OutputPixelMeta"], [0x44f3, "TimecodeScale"],
  [0xe7, "Timestamp"], [0xdf, "Duration_"], [0x12, "TrackNumber"], [0x13, "TrackUID"],
  [0x83, "TrackType"], [0x86, "CodecID"], [0x26, "CodecName"], [0x11, "CodecPrivate"],
  [0x2a, "CodecDecodeAll_"], [0xb0, "PixelWidth"], [0xba, "DisplayWidth"],
  [0xb1, "PixelHeight"], [0xbb, "DisplayHeight"], [0x54b0, "AspectRatioType"],
  [0x9a, "FlagInterlaced"], [0x55b2, "BitsPerChannel"], [0x55b1, "ColourMatrix"],
  [0x55b5, "TransferCharacteristic"], [0x55b6, "Primaries"], [0x55b7, "Range"],
  [0x55b3, "ChromaSubHorz"], [0x55b4, "ChromaSubVert"], [0x3e83, "FrameRate"],
  [0x2383e4, "DefaultDuration"], [0x3314f3, "DefaultDecodingDuration"],
  [0x53ac9b, "Position"], [0x51ab, "Annotation"], [0xec, "SimpleBlock"],
  [0xa4, "SeekID"], [0x1b1, "CueTime"], [0x1dbb, "Cues"], [0xbb, "DispH_"],
  [0x9c, "FlagLacing"], [0x22b59c, "Language"], [0x85, "DefaultDuration_"],
]);
const STRINGS = new Set([0x4282, 0x4d80, 0x5741, 0x86, 0x26, 0x4461, 0x22b59c]);
const FLOATS = new Set([0x4489, 0x3e83, 0x2383e4, 0x54b0, 0xb0n && 0]);

function readVINT(buf, p, keepMarker) {
  if (p >= buf.length) return null;
  const first = buf[p];
  if (first === 0) return null;
  let len = 1, mask = 0x80;
  while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
  if (len > 8) return null;
  let v = BigInt(keepMarker ? first : first & (mask - 1));
  for (let i = 1; i < len; i++) v = (v << 8n) | BigInt(buf[p + i]);
  return { value: Number(v), len, unknown: !keepMarker && v === (1n << BigInt(7 * len)) - 1n };
}
function readId(buf, p) {
  if (p >= buf.length) return null;
  const first = buf[p];
  let len = 1, mask = 0x80;
  while (len <= 4 && !(first & mask)) { len++; mask >>= 1; }
  let v = 0;
  for (let i = 0; i < len; i++) v = v * 256 + buf[p + i];
  return { value: v, len };
}
function uintVal(p, size) {
  let v = 0;
  for (let i = 0; i < size; i++) v = v * 256 + buf[p + i];
  return v;
}
function floatVal(p, size) {
  if (size === 4) return buf.readFloatBE(p);
  if (size === 8) return buf.readDoubleBE(p);
  return NaN;
}

let tracks = [];
let topCounts = {};
let maxDepthPrinted = 0;
let printed = [];

function walk(p, end, depth) {
  const stops = [];
  while (p + 2 <= end) {
    const id = readId(buf, p);
    if (!id) break;
    let q = p + id.len;
    const sz = readVINT(buf, q, false);
    if (!sz || sz.unknown) { stops.push({ id: id.value, at: p, size: -1 }); p = end; break; }
    q += sz.len;
    const body = q, bodyEnd = Math.min(q + sz.value, end);
    const name = MASTER.get(id.value) || NAMES.get(id.value) || "0x" + id.value.toString(16);
    topCounts[name] = (topCounts[name] || 0) + 1;
    maxDepthPrinted = Math.max(maxDepthPrinted, depth);

    if (MASTER.has(id.value)) {
      if (!(id.value === 0x1c53bb6b && depth >= 2)) {
        printed.push(`${"  ".repeat(depth)}${name} @${p} size=${sz.value}`);
        walk(body, bodyEnd, depth + 1);
      } else {
        printed.push(`${"  ".repeat(depth)}Cluster @${p} size=${sz.value} (payload skipped)`);
      }
    } else {
      let val;
      if (STRINGS.has(id.value)) val = JSON.stringify(buf.toString("latin1", body, bodyEnd).replace(/\0+$/, ""));
      else if (FLOATS.has(id.value) && (sz.value === 4 || sz.value === 8)) val = floatVal(body, sz.value);
      else if (sz.value <= 8) val = uintVal(body, sz.value);
      else val = `<${sz.value}B>`;
      if (id.value === 0x11) val = `(${sz.value}B) ${buf.subarray(body, bodyEnd).toString("hex")}`;
      if (id.value === 0xa4) val = `-> ${MASTER.get(uintVal(body, sz.value)) || "0x" + uintVal(body, sz.value).toString(16)}`;
      printed.push(`${"  ".repeat(depth)}${name} = ${val}   (size ${sz.value})`);
    }
    p = bodyEnd;
    if (bodyEnd <= p - 1 && sz.value === 0) break;
  }
  return stops;
}

const stops = walk(0, buf.length, 0);
console.log("\n=== WEBM / EBML STRUCTURE ===");
console.log(printed.slice(0, 260).join("\n"));
if (printed.length > 260) console.log(`... (${printed.length - 260} more lines, mostly blocks)`);
console.log("\nelement counts:", JSON.stringify(topCounts));
console.log("unknown-size stops:", JSON.stringify(stops));
