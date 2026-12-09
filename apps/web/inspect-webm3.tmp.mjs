// Parse the WebM interior assuming 0x18538067 is a mis-written Segment element.
import { readFileSync } from "node:fs";
const buf = readFileSync("tmp-hero-assets/hero.webm");

const MASTER = new Map([
  [0x1a45dfa3, "EBML"], [0x1853b62c, "Segment"], [0x174b6b, "SeekHead"],
  [0x114d9b74, "Seek"], [0x1549a966, "Info"], [0x1654ae6b, "Tracks"],
  [0x1e1a45d0, "TrackEntry"], [0x1741b468, "Video"], [0x165aaee9, "Audio"],
  [0x1c53bb6b, "Cluster"], [0xa0, "BlockGroup"], [0x1dbb, "Cues"],
  [0xb0, "CuePoint"], [0xaa, "CueTrackPositions"], [0x55b0, "Colour"],
]);
const S = new Map([
  [0x42f7, "EBMLVersion"], [0x42f2, "EBMLReadVersion"], [0x42f3, "EBMLMaxIDLength"],
  [0x42f4, "EBMLMaxSizeLength"], [0x4282, "DocType"], [0x4285, "DocTypeVersion"],
  [0x4287, "DocTypeReadVersion"], [0x4286, "EBML_Language"],
  [0x4d80, "MuxingApp"], [0x5741, "WritingApp"], [0x44ba, "SegmentUID"],
  [0x4489, "Duration"], [0x44f3, "TimecodeScale"], [0xe7, "Timestamp"],
  [0x53ab, "SeekID"], [0x53ac, "SeekPosition"], [0x73a4, "TrackUID"],
  [0x83, "TrackType"], [0x86, "CodecID"], [0x26, "CodecName"], [0x11, "CodecPrivate"],
  [0x2a, "CodecDecodeAll"], [0x22b59c, "Language"], [0x23e383, "DefaultDuration"],
  [0x55ee, "MaxBlockAdditionID"], [0x2ad7b1, "PixelWidth"], [0x2ad7b2, "PixelHeight"],
  [0x2ad7b0, "DisplayUnit"], [0x2ad7b3, "DisplayWidth"], [0x2ad7b4, "DisplayHeight"],
  [0x9a, "FlagInterlaced"], [0x53bf, "AlphaMode"], [0x55b1, "Matrix"],
  [0x55b2, "BitsPerChannel"], [0x55b5, "Transfer"], [0x55b6, "Primaries"],
  [0x55b7, "Range"], [0x55b8, "Gamma"], [0xe0, "PixelWidth_old"],
  [0xec, "SimpleBlock"], [0x9b, "Block"], [0xdf, "BlockDuration"],
  [0xb3, "CueTime"], [0x77, "CueTrack"], [0x71a3, "CueClusterPosition"],
  [0x71a7, "CueRelativePosition"], [0xdb, "CueTrackUID"],
]);
const STRINGS = new Set([0x4282, 0x4d80, 0x5741, 0x86, 0x26, 0x22b59c]);

function rid(p) {
  const f = buf[p];
  let len = 1, mask = 0x80;
  while (len <= 8 && !(f & mask)) { len++; mask >>= 1; }
  let v = 0;
  for (let i = 0; i < len; i++) v = v * 256 + buf[p + i];
  return { v, len };
}
function rsz(p) {
  const f = buf[p];
  let len = 1, mask = 0x80;
  while (len <= 8 && !(f & mask)) { len++; mask >>= 1; }
  let v = BigInt(f & (mask - 1));
  for (let i = 1; i < len; i++) v = (v << 8n) | BigInt(buf[p + i]);
  return { v: Number(v), len };
}
function dec(id, body, size) {
  if (STRINGS.has(id)) return JSON.stringify(buf.toString("latin1", body, body + size).replace(/\0+$/, ""));
  if (id === 0x11) return `(${size}B) ${buf.subarray(body, body + size).toString("hex")}`;
  if (id === 0x4489) return size === 8 ? buf.readDoubleBE(body) : buf.readFloatBE(body);
  if (id === 0x53ab) { const k = rid(body).v; return `${k.toString(16)} -> ${MASTER.get(k) || S.get(k) || "?"}`; }
  let v = 0;
  for (let i = 0; i < Math.min(size, 8); i++) v = v * 256 + buf[body + i];
  return v;
}

let lines = [];
let errors = [];
let clusterCount = 0, cueCount = 0, blockBytes = 0;

function walk(p, end, depth, isSegmentRoot) {
  let guard = 0;
  while (p + 2 <= end && guard++ < 200000) {
    const start = p;
    const id = rid(p);
    p += id.len;
    const sz = rsz(p);
    p += sz.len;
    if (p + sz.v > end + 1) { errors.push(`overflow at ${start}: id=0x${id.v.toString(16)} size=${sz.v} end=${end}`); return; }
    const known = MASTER.get(id.v) || S.get(id.v);
    const nm = known || `0x${id.v.toString(16)}?`;
    const isMaster = MASTER.has(id.v);
    if (id.v === 0x1c53bb6b) clusterCount++;
    if (id.v === 0xb0) cueCount++;

    if (isMaster) {
      lines.push(`${"  ".repeat(depth)}${nm} @${start} size=${sz.v}`);
      walk(p, p + sz.v, depth + 1, false);
    } else {
      if (depth <= 4) lines.push(`${"  ".repeat(depth)}${nm} = ${dec(id.v, p, sz.v)}`);
    }
    p += sz.v;
  }
  if (p !== end && guard < 200000) errors.push(`trailing ${end - p} bytes after ${depth}-level (end=${end}, reached=${p})`);
}

// treat 0x18538067 @36 as Segment
const segId = rid(36);
console.log("top-level element id:", segId.v.toString(16), "(canonical Segment = 1853b62c)");
const sz = rsz(36 + segId.len);
console.log("declared size:", sz.v, "-> spans to", 36 + segId.len + sz.len + sz.v, "of", buf.length);
walk(36 + segId.len + sz.len, buf.length, 1, true);

console.log("\n=== INTERIOR TREE ===");
console.log(lines.slice(0, 200).join("\n"));
console.log("\nclusters seen:", clusterCount, "| cue points:", cueCount);
console.log("structural errors:", errors.length ? errors.slice(0, 10) : "NONE — interior parses cleanly");
