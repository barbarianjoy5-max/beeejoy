// Byte-exact EBML header inspection + integrity check.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const buf = readFileSync("tmp-hero-assets/hero.webm");
console.log("bytes:", buf.length, "md5:", createHash("md5").update(buf).digest("hex"), "(storage etag was 935a215dedbed3dc22cf884eddf66eee)");

const hexdump = (start, len) => {
  for (let i = 0; i < len; i += 16) {
    const slice = buf.subarray(start + i, start + i + 16);
    const hex = [...slice].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    const ascii = [...slice].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join("");
    console.log(`  ${(start + i).toString(16).padStart(8, "0")}  ${hex.padEnd(47)}  |${ascii}|`);
  }
};
console.log("\n--- first 96 bytes ---");
hexdump(0, 96);
console.log("\n--- bytes around EBML header end (24..72) ---");
hexdump(24, 48);
console.log("\n--- last 64 bytes ---");
hexdump(buf.length - 64, 64);

// Known Matroska/WebM element IDs (canonical, from the spec)
const KNOWN = new Map([
  [0x1a45dfa3, "EBML"], [0x1853b62c, "Segment"], [0x174b6b, "SeekHead"],
  [0x1549a966, "Info"], [0x1654ae6b, "Tracks"], [0x1c53bb6b, "Cluster"],
  [0x1f43b675, "Tracks_"], [0x2ad7b1, "Void"], [0x2a9b74, "Void"],
  [0x4d80, "MuxingApp"], [0x5741, "WritingApp"], [0x4282, "DocType"],
  [0x42f2, "EBMLReadVersion"], [0x42f3, "EBMLMaxIDLength"], [0x42f4, "EBMLMaxSizeLength"],
  [0x42fa, "EBMLVersion"], [0x4285, "DocTypeVersion"], [0x4287, "DocTypeReadVersion"],
  [0xe7, "Timestamp"], [0x4489, "Duration"], [0x44f3, "TimecodeScale"],
  [0x86, "CodecID"], [0xb0, "PixelWidth"], [0xba, "DisplayWidth"],
  [0xb1, "PixelHeight"], [0xbb, "DisplayHeight"], [0x5d, "Video"], [0x74, "Audio"],
  [0x83, "TrackType"], [0x12, "TrackNumber"], [0x11, "CodecPrivate"],
]);

// scan for canonical element IDs anywhere in the file
console.log("\n--- canonical ID byte-pattern scan (first occurrence offset) ---");
for (const [id, name] of KNOWN) {
  const bytes = [];
  let n = id;
  const tmp = [];
  while (n > 0) { tmp.unshift(n & 0xff); n = Math.floor(n / 256); }
  const needle = Buffer.from(tmp);
  const at = buf.indexOf(needle);
  if (at >= 0) console.log(`  ${name.padEnd(18)} 0x${id.toString(16).padStart(8, "0")}  first @ ${at}${at === 0 ? " (file start)" : ""}`);
}

// Count Track/CodecID occurrences by searching the CodecID ascii strings
for (const s of ["V_VP8", "V_VP9", "V_AV1", "V_MPEG4/ISO/AVC", "A_VORBIS", "A_OPUS", "webm", "matroska"]) {
  let count = 0, from = 0, i;
  while ((i = buf.indexOf(Buffer.from(s, "latin1"), from)) >= 0) { count++; from = i + 1; }
  if (count) console.log(`  string "${s}" occurs ${count}x, first @ ${buf.indexOf(Buffer.from(s, "latin1"))}`);
}

// show any 'V_VP' / 'V_AV' style codec ids with context
const firstV = buf.indexOf(Buffer.from("V_VP", "latin1"));
const firstA = buf.indexOf(Buffer.from("V_AV", "latin1"));
if (firstV >= 0) { console.log("\n--- context around V_VP ---"); hexdump(firstV - 16, 48); }
if (firstA >= 0) { console.log("\n--- context around V_AV ---"); hexdump(firstA - 16, 48); }
