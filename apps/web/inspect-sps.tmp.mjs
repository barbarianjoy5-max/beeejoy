// Final probe: correct avcC record layout -> SPS decode; raw REST storage list.
import { readFileSync } from "node:fs";

const buf = readFileSync("tmp-hero-assets/current-hero.bin");
const idx = buf.indexOf(Buffer.from("avcC", "latin1"));
const boxStart = idx - 4;
const boxSize = buf.readUInt32BE(boxStart);
const rec = buf.subarray(idx + 4, boxStart + boxSize);

console.log("avcC record hex:", rec.toString("hex"));
const configurationVersion = rec[0];
const profile_idc = rec[1];
const profile_compat = rec[2];
const level_idc = rec[3];
const lengthSizeMinusOne = rec[4] & 0x3f;
const numSPS = rec[5] & 0x1f;
const spsLen = (rec[6] << 8) | rec[7];
const sps = rec.subarray(8, 8 + spsLen);
let o = 8 + spsLen;
const numPPS = rec[o];
const ppsLen = (rec[o + 1] << 8) | rec[o + 2];
const pps = rec.subarray(o + 3, o + 3 + ppsLen);

console.log("\n================ AVC DECODER CONFIGURATION RECORD ================");
console.log(`configurationVersion=${configurationVersion}`);
console.log(`AVCProfileIndication=${profile_idc}  profile_compatibility=0x${profile_compat.toString(16).padStart(2, "0")}`);
console.log(`AVCLevelIndication=${level_idc}  => Level ${(level_idc / 10).toFixed(1)}`);
console.log(`lengthSizeMinusOne=${lengthSizeMinusOne} (NAL length = ${lengthSizeMinusOne + 1} bytes)`);
console.log(`numSPS=${numSPS} spsLen=${spsLen}  SPS hex=${sps.toString("hex")}`);
console.log(`numPPS=${numPPS} ppsLen=${ppsLen}  PPS hex=${pps.toString("hex")}`);
console.log(`avcC chroma_format_idc=${rec[rec.length - 3] & 0x03} bit_depth_luma_minus8=${rec[rec.length - 2] & 0x07} bit_depth_chroma_minus8=${rec[rec.length - 1] & 0x07}`);

// ---------------- SPS bitstream ----------------
const raw = sps.subarray(1);
const rbsp = [];
for (let i = 0; i < raw.length; i++) {
  if (i + 2 < raw.length && raw[i] === 0 && raw[i + 1] === 0 && raw[i + 2] === 3) { rbsp.push(0, 0); i += 2; }
  else rbsp.push(raw[i]);
}
const bs = Buffer.from(rbsp);
let bit = 0;
const u = (n) => { let v = 0; for (let i = 0; i < n; i++) { v = (v << 1) | ((bs[bit >> 3] >> (7 - (bit & 7))) & 1); bit++; } return v >>> 0; };
const ue = () => { let z = 0; while (bit < bs.length * 8 && u(1) === 0) z++; return z === 0 ? 0 : ((1 << z) + u(z) - 1) >>> 0; };

const P = u(8), C = u(8), L = u(8);
const spsid = ue();
let chroma = 1, bdl = 8, bdc = 8, sep = 0, scaling = 0;
const HIGH = [100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135];
if (HIGH.includes(P)) {
  chroma = ue();
  if (chroma === 3) sep = u(1);
  bdl = ue() + 8;
  bdc = ue() + 8;
  const qrd = u(1);
  scaling = u(1);
}
const log2MaxFrameNum = ue() + 4;
const pocType = ue();
if (pocType === 0) ue(); else { u(1); u(1); ue(); }
const mbOnly = u(1);
const interlace = mbOnly ? 0 : u(1);
const picW = ue(), picH = ue();
const cropFlag = u(1);
let cl = 0, cr = 0, ct = 0, cb = 0;
if (cropFlag) { cl = ue(); cr = ue(); ct = ue(); cb = ue(); }

let fps = null, sar = null, num = 0, den = 0, fixed = null;
let vui = 0;
if (u(1)) {
  vui = 1;
  if (u(1)) { const ar = u(16), ad = u(16); sar = `${ar}:${ad}`; }
  if (u(1)) u(1);
  if (u(1)) { const videoSignalType = u(3); const fullRangeFlag = u(1); if (u(1)) { u(8); u(8); u(8); if (u(1)) { u(8); u(8); u(8); u(8); u(8); } } else fullRangeFlag2 = fullRangeFlag; }
}
var fullRangeFlag2 = null;
if (vui) {
  // re-parse would need position tracking; do a second pass below instead
}

const subW = chroma === 1 || chroma === 2 ? 2 : 1;
const subH = chroma === 1 ? 2 : 1;
const W = (picW + 1) * 16 - (cl + cr) * subW;
const H = (2 - mbOnly) * (picH + 1) * 16 - (ct + cb) * subH;
const names = { 66: "Baseline", 77: "Main", 88: "Extended", 100: "High", 110: "High 10", 122: "High 4:2:2", 244: "High 4:4:4" };

console.log("\n================ SPS DECODE ================");
console.log(`profile_idc=${P} (${names[P] || "?"})  constraints=0x${C.toString(16)}  level_idc=${L} (Level ${(L / 10).toFixed(1)})`);
console.log(`chroma_format_idc=${chroma} (${chroma === 1 ? "4:2:0" : chroma === 2 ? "4:2:2" : "4:4:4"})  bit_depth_luma=${bdl}  bit_depth_chroma=${bdc}  separate_colour_plane=${sep}`);
console.log(`frame_mbs_only_flag=${mbOnly} (progressive=${mbOnly === 1})  log2_max_frame_num=${log2MaxFrameNum}  pic_order_cnt_type=${pocType}`);
console.log(`pic_size_in_mbs=${picW}x${picH} => coded ${W}x${H} (crop=${cropFlag} ${cl}/${cr}/${ct}/${cb})`);

// full VUI pass on a fresh cursor
{
  bit = 0;
  u(8); u(8); u(8); ue();
  if (HIGH.includes(P)) { const c = ue(); if (c === 3) u(1); ue(); ue(); u(1); if (u(1)) { console.log("  (scaling matrices present)"); } }
  ue();
  const pt = ue();
  if (pt === 0) ue(); else { u(1); u(1); ue(); }
  const m = u(1);
  if (!m) u(1);
  ue(); ue();
  if (u(1)) { const cf = u(1); if (cf) { ue(); ue(); ue(); ue(); } }
  if (u(1)) {
    if (u(1)) { const ar = u(16), ad = u(16); sar = `${ar}:${ad}`; }
    if (u(1)) u(1);
    if (u(1)) {
      const vst = u(3); const fr = u(1);
      console.log(`  VUI colour_description: present=${vst === 2 ? "ECA/ITU-R_BT709" : vst === 1 ? "BT.709" : vst === 5 ? "BT.601" : vst === 6 ? "BT.2020" : vst === 9 ? "fully-specified" : `codept=${vst}`}  video_full_range_flag=${fr} (0=limited, 1=full)`);
      if (u(1)) { const m1 = u(8), m2 = u(8), m3 = u(8); console.log(`  colour primaries=${m1} transfer=${m2} matrix=${m3}`); if (u(1)) { u(8); u(8); u(8); u(8); u(8); } }
    }
    if (u(1)) { const cidx = u(4), cc = u(4); console.log(`  chroma_loc: left=${cidx} top=${cc}`); }
    if (u(1)) {
      num = u(32); den = u(32); fixed = u(1);
      fps = den / (2 * num);
      console.log(`  VUI timing: num_units_in_tick=${num} time_scale=${den} fixed_frame_rate_flag=${fixed} => fps=${fps.toFixed(3)}`);
    } else console.log("  VUI timing: ABSENT (no framerate signalled)");
    if (u(1)) u(1);
    if (u(1)) u(1);
  } else console.log("  VUI: ABSENT");
}

console.log(`\nFINAL: ${W}x${H}, H.264 ${names[P]} Level ${(L / 10).toFixed(1)}, 4:${chroma === 1 ? "2:0" : "?"}, ${bdl}-bit${fps ? `, ${fps.toFixed(2)} fps` : ""}`);

// ---------------- raw REST storage list ----------------
const BASE = "https://js5krty8.ap-southeast.insforge.app/api/storage/buckets/public-assets/objects";
const HDRS = { Authorization: "Bearer ik_a9d29280b2f290ca4a5a39f540c254f3" };
for (const q of ["?prefix=animations", ""]) {
  const r = await fetch(BASE + q, { headers: HDRS });
  const j = await r.json().catch(() => null);
  console.log(`\n=== GET ${BASE}${q} -> ${r.status} ===`);
  const items = j?.data ?? j;
  if (Array.isArray(items)) {
    for (const it of items) console.log(`  ${it.name ?? it.path}  size=${it.size ?? it.metadata?.size} mime=${it.mimeType ?? it.metadata?.mimeType}`);
  } else console.log(JSON.stringify(j).slice(0, 1500));
}
