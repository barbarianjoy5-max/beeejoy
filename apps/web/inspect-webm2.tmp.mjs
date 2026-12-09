// Authoritative WebM structure dump using the canonical Matroska element-ID table.
import { readFileSync } from "node:fs";

const buf = readFileSync("tmp-hero-assets/hero.webm");

// Canonical Matroska IVF element IDs (spec table). Master elements have children.
const MASTER = new Map([
  [0x1a45dfa3, "EBML"], [0x1853b62c, "Segment"], [0x174b6b, "SeekHead"],
  [0x114d9b74, "Seek"], [0x1549a966, "Info"], [0x1654ae6b, "Tracks"],
  [0x1e1a45d0, "TrackEntry"], [0x1741b468, "TrackVideo"], [0x165aaee9, "TrackAudio"],
  [0x1b538667, "TrackTimestampScale"], [0x55b0, "Colour"], [0x2e3410, "Projection"],
  [0x1c53bb6b, "Cluster"], [0xa0, "BlockGroup"], [0xa1, "BlockAdditions"],
  [0x75a1b0, "CueTracks"], [0xb0, "CueTrackPositions"], [0xa7, "CuePoint"],
  [0xd7, "CueTime"], [0xb6, "CueTrackUIDs"], [0x2ad7b1, "OutputPixelMeta"],
]);
// Some masters are 1-byte IDs which collide with data bytes; handle by depth only.
const MASTER1 = new Map([[0xe1, "Audio_"], [0xdd, "Video_"]]);

const E = new Map([
  [0x42f7, "EBMLVersion"], [0x42f2, "EBMLReadVersion"], [0x42f3, "EBMLMaxIDLength"],
  [0x42f4, "EBMLMaxSizeLength"], [0x4282, "DocType"], [0x4285, "DocTypeVersion"],
  [0x4287, "DocTypeReadVersion"], [0x4286, "Language(EBML)"],
  [0x4d80, "MuxingApp"], [0x5741, "WritingApp"], [0x44ba, "SegmentUID"],
  [0x4444, "SegmentFamily"], [0x4461, "SegmentFilename"],
  [0x4489, "Duration"], [0x44f3, "TimecodeScale"], [0x447a, "TagDefault"],
  [0xe7, "Timestamp"], [0xab, "GlobalTimestamp"],
  [0x53ab, "SeekID"], [0x53ac, "SeekPosition"],
  [0xaa, "FlagCrc"], [0x66, "TrackUID"], [0x57, "TrackType(83?)"], [0x83, "TrackType"],
  [0x85, "TrackUID_"], [0x86, "CodecID"], [0x26, "CodecName"], [0x11, "CodecPrivate"],
  [0x2a, "CodecDecodeAll"], [0x22b59c, "Language"], [0x8e, "DefaultDuration"],
  [0x23e383, "DefaultDuration"], [0x55ee, "MaxBlockAdditionID"], [0x1f43b675, "MuxingApp_"],
  [0xb0, "PixelWidth(1-byte!)"], [0xb1, "PixelHeight(1-byte!)"],
  [0x54b0, "DisplayWidth"], [0x54ba, "DisplayHeight"], [0x54aa, "DisplayUnit"],
  [0x55b1, "ColourMatrix"], [0x55b2, "BitsPerChannel"], [0x55b3, "ChromaSubHorz"],
  [0x55b4, "ChromaSubVert"], [0x55b5, "TransferCharacteristic"], [0x55b6, "Primaries"],
  [0x55b7, "ColorRange"], [0x55b8, "GammaValue"], [0x9a, "FlagInterlaced"],
  [0x2ad7b1, "PixelWidth"], [0x2ad7b2, "PixelHeight"], [0x2ad7b3, "DisplayedWidth"],
  [0x2ad7b4, "DisplayedHeight"], [0x2ad7b0, "DisplayUnit"],
  [0xe0, "Video"], [0xe1, "Audio"], [0xe2, "TrackType?"],
  [0xec, "SimpleBlock"], [0x9b, "Block"], [0xa4, "BlockAdditional?"],
  [0xdf, "BlockDuration"], [0x9e, "Audio_"], [0xc0, "CodecPrivate_"],
]);
// Matroska Video tracking elements (canonical):
const V_IDS = new Map([[0x9a, "FlagInterlaced"], [0x53b9, "StereoMode"], [0x53bb, "AlphaMode"],
  [0x53c0, "OldDisplayWidth_"], [0x53cd, "PixelCropBottom"], [0x53cb, "PixelCropTop"],
  [0x53cc, "PixelCropLeft"], [0x53a6, "PixelCropRight"], [0x53b0, "Unknown_"],
  [0x53b1, "Unknown_"], [0x53b2, "Unknown_"], [0x53b3, "Unknown_"],
  [0x2ad7b1, "PixelWidth"], [0x2ad7b2, "PixelHeight"], [0x2ad7b0, "DisplayUnit"],
  [0x2ad7b3, "DisplayWidth"], [0x2ad7b4, "DisplayHeight"], [0x2ad7b5, "DisplayChanged"]]);

const ALL = new Map([...E, ...V_IDS, ...MASTER, ...MASTER1]);
const STRINGS = new Set([0x4282, 0x4d80, 0x5741, 0x86, 0x26, 0x4461, 0x22b59c, 0x4286]);
const FLOATSZ = new Set([0x4489, 0x55b8]);

let out = [];
let counts = {};
let segmentDataStart = -1;
let seeks = [];
let trackEntries = [];
let curTrack = null;

function readId(p) {
  const first = buf[p];
  if (first === undefined) return null;
  let len = 1, mask = 0x80;
  while (len <= 4 && !(first & mask)) { len++; mask >>= 1; }
  if (len > 4) return null;
  let v = 0;
  for (let i = 0; i < len; i++) v = v * 256 + buf[p + i];
  return { v, len };
}
function readSize(p) {
  const first = buf[p];
  if (first === undefined || first === 0) return null;
  let len = 1, mask = 0x80;
  while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
  if (len > 8) return null;
  let v = BigInt(first & (mask - 1));
  for (let i = 1; i < len; i++) v = (v << 8n) | BigInt(buf[p + i]);
  return { v: Number(v), len, unknown: v === (1n << BigInt(7 * len)) - 1n };
}
function decode(id, body, size) {
  if (STRINGS.has(id)) return JSON.stringify(buf.toString("latin1", body, body + size).replace(/\0+$/, ""));
  if (FLOATSZ.has(id) && (size === 4 || size === 8)) return size === 4 ? buf.readFloatBE(body) : buf.readDoubleBE(body);
  if (id === 0x11) return `<${size}B hex> ` + buf.subarray(body, body + size).toString("hex");
  if (size > 8) return `<${size}B>`;
  let v = 0;
  for (let i = 0; i < size; i++) v = v * 256 + buf[body + i];
  return v;
}

function walk(p, end, depth, path) {
  while (p + 2 <= end) {
    const id = readId(p);
    if (!id) { out.push(`${"  ".repeat(depth)}!! unreadable ID @${p}`); return; }
    let q = p + id.len;
    const sz = readSize(q);
    if (!sz) { out.push(`${"  ".repeat(depth)}!! unreadable SIZE @${q} (id 0x${id.v.toString(16)})`); return; }
    if (sz.unknown) { out.push(`${"  ".repeat(depth)}!! UNKNOWN-SIZE stream element 0x${id.v.toString(16)} @${p}`); p = q + sz.len; continue; }
    q += sz.len;
    const name = ALL.get(id.v) || `0x${id.v.toString(16)}(UNKNOWN)`;
    counts[ALL.get(id.v) || `0x${id.v.toString(16)}`] = (counts[ALL.get(id.v) || `0x${id.v.toString(16)}`] || 0) + 1;
    const isMaster = MASTER.has(id.v) || (depth >= 1 && MASTER1.has(id.v));

    if (isMaster) {
      out.push(`${"  ".repeat(depth)}${MASTER.has(id.v) ? ALL.get(id.v) : name} @${p} size=${sz.v}  [master]`);
      if (id.v === 0x1853b62c) segmentDataStart = q;
      if (id.v === 0x1e1a45d0) { curTrack = {}; trackEntries.push(curTrack); }
      if (id.v === 0x1c53bb6b && depth >= 2) { p = q + sz.v; continue; }  // skip cluster payload
      walk(q, Math.min(q + sz.v, end), depth + 1, path + "/" + name);
    } else {
      const val = decode(id.v, q, sz.v);
      out.push(`${"  ".repeat(depth)}${name} @${p} = ${val}`);
      if (id.v === 0x53ab) seeks.push({ id: buf.readUInt32BE(q) });
      if (id.v === 0x53ac && seeks.length) seeks[seeks.length - 1].pos = val;
      if (curTrack) curTrack[name] = val;
    }
    p = q + sz.v;
  }
}

walk(0, buf.length, 0, "");

console.log("=== EBML TREE ===");
console.log(out.slice(0, 120).join("\n"));
console.log(`\n=== ELEMENT COUNTS === ${JSON.stringify(counts, null, 1)}`);
console.log(`\nSegment data starts at byte: ${segmentDataStart}`);
console.log(`SeekHead entries: ${JSON.stringify(seeks)}`);
console.log(`\nTrack entries: ${JSON.stringify(trackEntries, null, 2)}`);

// canonical Segment presence
console.log(`\ncanonical Segment id (18 53 b6 2c) present? ${buf.indexOf(Buffer.from([0x18, 0x53, 0xb6, 0x2c])) >= 0}`);
console.log(`bytes at 0x24: ${buf.subarray(0x24, 0x34).toString("hex")}`);
