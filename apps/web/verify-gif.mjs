// Browser verification script for Hero GIF fix
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_DIR = 'C:\\Users\\joy\\.gemini\\antigravity\\brain\\de5c155e-18ca-4154-b7d4-059460203bb0';
const URL = 'http://localhost:3000';

const viewports = [
  { name: 'desktop-1440', w: 1440, h: 900 },
  { name: 'laptop-1366', w: 1366, h: 768 },
  { name: 'mobile-390', w: 390, h: 844 },
];

for (const { name, w, h } of viewports) {
  const out = join(OUT_DIR, `hero-gif-${name}.png`);
  const js = `
    (async () => {
      await new Promise(r => setTimeout(r, 4000));
      const img = document.querySelector('img[src*="hero-media"]');
      if (!img) return JSON.stringify({ found: false });
      return JSON.stringify({
        found: true,
        complete: img.complete,
        naturalW: img.naturalWidth,
        naturalH: img.naturalHeight,
        rect: img.getBoundingClientRect(),
        display: getComputedStyle(img).display,
        visibility: getComputedStyle(img).visibility,
        opacity: getComputedStyle(img).opacity,
      });
    })();
  `.trim().replace(/\n\s+/g, ' ');

  try {
    execSync(
      `"${CHROME}" --headless=new --disable-gpu --no-sandbox --window-size=${w},${h} --screenshot="${out}" "${URL}"`,
      { timeout: 30000, stdio: 'pipe' }
    );
    console.log(`[${name}] Screenshot saved: ${out}`);
  } catch (e) {
    console.error(`[${name}] Screenshot error: ${e.message}`);
  }
}

console.log('Done. Check artifact directory for screenshots.');
