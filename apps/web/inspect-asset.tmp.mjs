// Read-only asset probe: HTTP headers + container/codec identification.
import { writeFileSync, mkdirSync } from "node:fs";

const URL_ =
  "https://js5krty8.ap-southeast.insforge.app/api/storage/buckets/public-assets/objects/animations%2Fhero-animation-1793915475948.mp4";

mkdirSync("tmp-hero-assets", { recursive: true });

const show = (label, r) => {
  console.log(`\n=== ${label} === status ${r.status}`);
  for (const [k, v] of r.headers) console.log(`  ${k}: ${v}`);
};

show("GET (no range)", await fetch(URL_));
const r2 = await fetch(URL_, { headers: { Range: "bytes=0-1023" } });
show("GET Range bytes=0-1023", r2);
console.log("  -> range body bytes:", (await r2.arrayBuffer()).byteLength);
show("HEAD", await fetch(URL_, { method: "HEAD" }));

const buf = Buffer.from(await (await fetch(URL_)).arrayBuffer());
console.log(`\n=== FILE === ${buf.length} bytes (${(buf.length / 1048576).toFixed(2)} MB)`);
writeFileSync("tmp-hero-assets/current-hero.bin", buf);
console.log("first 32 hex:", buf.subarray(0, 32).toString("hex"));

const fourcc = (b) => b.toString("latin1");
const topType = fourcc(buf.subarray(4, 8));

// Generic ISO-BMFF box walker over [start,end)
function boxes(buf, start, end) {
  const out = [];
  let off = start;
  while (off + 8 <= end) {
    let size = buf.readUInt32BE(off);
    let hdr = 8;
    const typ = fourcc(buf.subarray(off + 4, off + 8));
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(off + 8));
      hdr = 16;
    } else if (size === 0) {
      size = end - off;
    }
    if (size < hdr || off + size > end) break;
    out.push({ typ, off, size, hdr, body: off + hdr });
    off += size;
  }
  return out;
}

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "dinf", "edts", "mvex", "iref"]);

function findAll(buf, want, start, end, depth = 0) {
  const res = [];
  if (depth > 9) return res;
  for (const b of boxes(buf, start, end)) {
    if (b.typ === want) res.push(b);
    if (CONTAINERS.has(b.typ)) {
      let body = b.body;
      if (b.typ === "mdia" || b.typ === "minf") body = body; // no version field on these
      res.push(...findAll(buf, want, body, b.off + b.size, depth + 1));
    }
  }
  return res;
}

if (topType === "ftyp") {
  console.log("\n=== CONTAINER: MP4 / ISO-BMFF ===");
  console.log("major_brand:", fourcc(buf.subarray(8, 12)));
  console.log("compatible_brands:", boxes(buf, 0, buf.readUInt32BE(0))[0] ? [...Array(Math.floor((buf.readUInt32BE(0) - 16) / 4))].map((_, i) => fourcc(buf.subarray(16 + i * 4, 20 + i * 4))).join(", ") : "");

  const top = boxes(buf, 0, buf.length);
  console.log("\n=== TOP-LEVEL BOXES ===");
  for (const b of top) console.log(`  ${b.typ}  off=${b.off}  size=${b.size}`);
  const moov = top.find((b) => b.typ === "moov");
  const mdat = top.find((b) => b.typ === "mdat");
  if (moov && mdat) console.log(`\nfaststart (moov@${moov.off} < mdat@${mdat.off}): ${moov.off < mdat.off}`);

  if (moov) {
    const mvhd = findAll(buf, "mvhd", moov.body, moov.off + moov.size)[0];
    if (mvhd) {
      const ver = buf[mvhd.body];
      const o = mvhd.body;
      if (ver === 0) {
        const ts = buf.readUInt32BE(o + 12), dur = buf.readUInt32BE(o + 16);
        console.log(`\n=== mvhd === timescale=${ts} duration=${dur} seconds=${(dur / ts).toFixed(3)}`);
      } else {
        const ts = buf.readUInt32BE(o + 20);
        const dur = Number(buf.readBigUInt64BE(o + 24));
        console.log(`\n=== mvhd === ver=${ver} timescale=${ts} duration=${dur} seconds=${(dur / ts).toFixed(3)}`);
      }
    }
  }

  console.log("\n=== TRACKS / CODECS ===");
  for (const stsd of findAll(buf, "stsd", 0, buf.length)) {
    const cnt = buf.readUInt32BE(stsd.body + 8);
    let p = stsd.body + 12;
    for (let i = 0; i < cnt && p + 8 <= buf.length; i++) {
      const esize = buf.readUInt32BE(p);
      if (esize < 8) break;
      const fcc = fourcc(buf.subarray(p + 4, p + 8));
      console.log(`\n  entry[${i}] fourcc=${fcc} size=${esize}`);
      if (/v[0-9]|mp4v|av01|vp0[89]|hvc1|hev1|avc1/.test(fcc)) {
        const v = p + 8 + 6 + 2 + 16 + 2 + 2;
        console.log(`      width=${buf.readUInt16BE(v)} height=${buf.readUInt16BE(v + 2)}`);
        console.log(`      horiz_resolution=${buf.readUInt32BE(v + 4) / 65536} vert_resolution=${buf.readUInt32BE(v + 8) / 65536}`);
        const n = buf[v + 12];
        console.log(`      compressor="${buf.subarray(v + 13, v + 13 + n).toString("latin1")}"`);
        const cfgStart = v + 82 + 2;
        const cfgSize = buf.readUInt16BE(cfgStart);
        const cfg = buf.subarray(cfgStart + 2, cfgStart + 2 + cfgSize);
        console.log(`      config_size=${cfgSize} head_hex=${cfg.subarray(0, Math.min(24, cfg.length)).toString("hex")}`);
        if (fcc === "avc1" && cfg.length >= 8) {
          const spsLen = cfg[5] & 0x1f;
          console.log(`      [avcC] profile_idc=${cfg[1]} compat=${cfg[2].toString(16)} level_idc=${cfg[3]}`);
          console.log(`      [avcC] SPS hex=${cfg.subarray(6, 6 + spsLen).toString("hex")}`);
        }
        if (fcc.startsWith("hv") && cfg.length >= 14) {
          console.log(`      [hvcC] profile_space/tier/profile_idc=${cfg[0].toString(16)} ${cfg[1].toString(16)} ${cfg[2]}`);
        }
        if (fcc === "vp09" && cfg.length >= 8) {
          console.log(`      [vpcC] profile=${cfg[0]} level=${cfg[1]} bit_depth=${cfg[2] >> 4} chroma_subsampling=${cfg[2] & 0x07} video_full_range=${(cfg[3] & 0x80) >> 7}`);
        }
        if (fcc === "av01" && cfg.length >= 4) {
          console.log(`      [av1C] seq_header_first_bytes=${cfg.subarray(0, 4).toString("hex")}`);
        }
      }
      if (fcc === "mp4a" || fcc === "soun") console.log("      (audio sample entry)");
      p += esize;
    }
  }

  console.log("\n=== TIME/SPACE (stts) & SYNC (stss) ===");
  for (const stts of findAll(buf, "stts", 0, buf.length)) {
    const cnt = buf.readUInt32BE(stts.body + 8);
    let total = 0;
    const runs = [];
    for (let i = 0; i < cnt; i++) {
      const c = buf.readUInt32BE(stts.body + 12 + i * 8);
      const d = buf.readUInt32BE(stts.body + 16 + i * 8);
      total += c;
      if (runs.length < 4) runs.push(`count=${c} delta=${d}`);
    }
    console.log(`  stts entries=${cnt} total_samples=${total} runs=[${runs.join("; ")}]`);
  }
  for (const stss of findAll(buf, "stss", 0, buf.length)) {
    console.log(`  stss sync_samples=${buf.readUInt32BE(stss.body + 8)} (present => partial keyframes)`);
  }
  console.log(`  stss box found: ${findAll(buf, "stss", 0, buf.length).length > 0}`);
} else {
  const isEBML = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  console.log(isEBML ? "\n=== CONTAINER: WebM/Matroska (EBML) ===" : `\n=== UNKNOWN CONTAINER: ${topType} ===`);
}
