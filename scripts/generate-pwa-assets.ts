import fs from "fs";
import path from "path";
import zlib from "zlib";

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcPayload = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(crcPayload) >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

/**
 * Creates a valid RGBA PNG Buffer
 */
function createPngBuffer(
  width: number,
  height: number,
  getPixel: (x: number, y: number) => [number, number, number, number]
): Buffer {
  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(height * rowSize);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    raw[rowOffset] = 0; // Filter: None
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = getPixel(x, y);
      const pxOffset = rowOffset + 1 + x * 4;
      raw[pxOffset] = r;
      raw[pxOffset + 1] = g;
      raw[pxOffset + 2] = b;
      raw[pxOffset + 3] = a;
    }
  }

  const compressed = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Draws the Foundit emblem (concentric bullseye target) with antialiasing
 */
function renderFounditIcon(size: number, isMaskable = false): Buffer {
  const cx = size / 2;
  const cy = size / 2;

  // Scaling factor for safe area if maskable
  const scale = isMaskable ? 0.75 : 0.85;
  const outerRadius = (size * 0.44) * scale;
  const outerRingThickness = Math.max(2, size * 0.045);
  const innerDotRadius = (size * 0.14) * scale;

  return createPngBuffer(size, size, (x, y) => {
    const dist = Math.hypot(x - cx, y - cy);

    // Background: Dark charcoal #1A1A1A (26, 26, 26)
    let r = 26;
    let g = 26;
    let b = 26;
    let a = 255;

    // Check inner solid dot (pure white #FFFFFF)
    const dotDelta = dist - innerDotRadius;
    if (dotDelta <= 1) {
      const alpha = Math.max(0, Math.min(1, 0.5 - dotDelta));
      return [
        Math.round(255 * alpha + r * (1 - alpha)),
        Math.round(255 * alpha + g * (1 - alpha)),
        Math.round(255 * alpha + b * (1 - alpha)),
        255,
      ];
    }

    // Check outer ring
    const ringInner = outerRadius - outerRingThickness;
    const ringOuter = outerRadius;

    if (dist >= ringInner - 1 && dist <= ringOuter + 1) {
      let alpha = 1;
      if (dist < ringInner) {
        alpha = Math.max(0, Math.min(1, dist - (ringInner - 1)));
      } else if (dist > ringOuter) {
        alpha = Math.max(0, Math.min(1, 1 - (dist - ringOuter)));
      }
      return [
        Math.round(255 * alpha + r * (1 - alpha)),
        Math.round(255 * alpha + g * (1 - alpha)),
        Math.round(255 * alpha + b * (1 - alpha)),
        255,
      ];
    }

    return [r, g, b, a];
  });
}

const PUBLIC_DIR = path.join(process.cwd(), "public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");

if (!fs.existsSync(PUBLIC_DIR)) fs.mkdirSync(PUBLIC_DIR, { recursive: true });
if (!fs.existsSync(ICONS_DIR)) fs.mkdirSync(ICONS_DIR, { recursive: true });

// 1. Generate PNG Icons
console.log("Generating PWA icons...");
fs.writeFileSync(path.join(ICONS_DIR, "icon-192.png"), renderFounditIcon(192, false));
fs.writeFileSync(path.join(ICONS_DIR, "icon-512.png"), renderFounditIcon(512, false));
fs.writeFileSync(path.join(ICONS_DIR, "icon-maskable-192.png"), renderFounditIcon(192, true));
fs.writeFileSync(path.join(ICONS_DIR, "icon-maskable-512.png"), renderFounditIcon(512, true));
fs.writeFileSync(path.join(ICONS_DIR, "apple-touch-icon.png"), renderFounditIcon(180, false));

// 2. Generate SVG Icons
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="104" fill="#1A1A1A"/>
  <circle cx="256" cy="256" r="176" fill="none" stroke="#FFFFFF" stroke-width="28"/>
  <circle cx="256" cy="256" r="56" fill="#FFFFFF"/>
</svg>`;
fs.writeFileSync(path.join(ICONS_DIR, "icon.svg"), svgContent);
fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.svg"), svgContent);

// 3. Generate Web App Manifest
const manifest = {
  name: "Foundit — Campus Lost & Found",
  short_name: "Foundit",
  description: "Campus lost and found property recovery registry. Report, search, and reclaim items on campus.",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "any",
  background_color: "#F9F9FB",
  theme_color: "#1A1A1A",
  categories: ["education", "utilities", "productivity"],
  icons: [
    {
      src: "/icons/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icons/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icons/icon-maskable-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "maskable",
    },
    {
      src: "/icons/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
    {
      src: "/icons/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icons/icon.svg",
      sizes: "any",
      type: "image/svg+xml",
      purpose: "any",
    },
  ],
};

fs.writeFileSync(
  path.join(PUBLIC_DIR, "manifest.webmanifest"),
  JSON.stringify(manifest, null, 2)
);
fs.writeFileSync(
  path.join(PUBLIC_DIR, "manifest.json"),
  JSON.stringify(manifest, null, 2)
);

// 4. Generate Offline Fallback Page
const offlineHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Offline — Foundit Campus Lost &amp; Found</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background-color: #F9F9FB;
      color: #1A1A1A;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 1.5rem;
    }
    .card {
      background: #FFFFFF;
      border: 1px solid #E4E4E7;
      border-radius: 1.25rem;
      padding: 2.25rem 2rem;
      max-width: 420px;
      width: 100%;
      text-align: center;
      box-shadow: 0 1px 3px 0 rgba(0,0,0,0.04);
    }
    .icon {
      width: 3.5rem;
      height: 3.5rem;
      background: #1A1A1A;
      color: white;
      border-radius: 1rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 1.25rem;
    }
    h1 {
      font-size: 1.25rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin-bottom: 0.5rem;
    }
    p {
      font-size: 0.8125rem;
      line-height: 1.5;
      color: #71717A;
      margin-bottom: 1.5rem;
    }
    .btn {
      display: inline-block;
      width: 100%;
      background: #1A1A1A;
      color: #FFFFFF;
      font-size: 0.875rem;
      font-weight: 600;
      padding: 0.75rem 1rem;
      border-radius: 0.75rem;
      border: none;
      cursor: pointer;
      text-decoration: none;
      transition: background 0.15s ease;
    }
    .btn:hover {
      background: #09090B;
    }
    .footer-text {
      margin-top: 1rem;
      font-size: 0.6875rem;
      color: #A1A1AA;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="1" y1="1" x2="23" y2="23"></line>
        <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
        <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
        <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
        <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
        <line x1="12" y1="20" x2="12.01" y2="20"></line>
      </svg>
    </div>
    <h1>No Internet Connection</h1>
    <p>
      Foundit requires an active connection to Christ College campus registry for secure item verification and live claims. Please reconnect to continue.
    </p>
    <button class="btn" onclick="window.location.reload()">Retry Connection</button>
    <div class="footer-text">Christ College of Engineering • Campus Lost &amp; Found</div>
  </div>
</body>
</html>`;

fs.writeFileSync(path.join(PUBLIC_DIR, "offline.html"), offlineHtml);

console.log("PWA static assets generated successfully!");
