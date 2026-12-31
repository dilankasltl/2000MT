import fs from 'fs';
import path from 'path';
import { Resvg } from '@resvg/resvg-js';

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function trophySvg(x, y, scale = 1.35) {
  return `
  <g transform="translate(${x}, ${y}) scale(${scale})">
    <path d="M6 4H18V10C18 13.3137 15.3137 16 12 16C8.68629 16 6 13.3137 6 10V4Z" fill="#F4C542" stroke="#D49B1A" stroke-width="1.5"/>
    <path d="M6 6H3.5C3.5 9.5 4.5 11.5 6.5 11.5" fill="none" stroke="#F4C542" stroke-width="2" stroke-linecap="round"/>
    <path d="M18 6H20.5C20.5 9.5 19.5 11.5 17.5 11.5" fill="none" stroke="#F4C542" stroke-width="2" stroke-linecap="round"/>
    <rect x="10.5" y="16" width="3" height="3.5" fill="#D49B1A"/>
    <rect x="7.5" y="19.5" width="9" height="2.2" rx="1" fill="#8B5A2B"/>
  </g>`;
}

export function buildMilestoneBannerSvg({
  cumulativeMt = 2000.2,
  targetMt = 2000,
  subtitle = 'Four Plants. One Team. One Historic Milestone.',
}) {
  const numMt = Number(cumulativeMt) || 2000;
  const target = Number(targetMt) > 0 ? Number(targetMt) : 2000;
  const pct = ((numMt / target) * 100).toFixed(2);
  const formattedMt = numMt.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="450" viewBox="0 0 1200 450">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b4a2b"/>
      <stop offset="100%" stop-color="#07381f"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="450" fill="url(#bgGrad)"/>

  ${trophySvg(375, 34, 1.45)}
  <text x="600" y="62" text-anchor="middle" fill="#F3D265" font-family="Noto Sans, sans-serif" font-size="32" font-weight="700" letter-spacing="2">WE MADE HISTORY!</text>
  ${trophySvg(790, 34, 1.45)}

  <text x="600" y="175" text-anchor="middle" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2" font-family="Noto Sans, sans-serif" font-size="94" font-weight="700">${escapeXml(formattedMt)} MT</text>

  <text x="600" y="226" text-anchor="middle" fill="#F3D265" stroke="#F3D265" stroke-width="0.6" font-family="Noto Sans, sans-serif" font-size="27" font-weight="700" letter-spacing="1">${escapeXml(pct)}% ACHIEVED</text>

  <rect x="28" y="264" width="1144" height="5" rx="2.5" fill="#E5C158"/>

  <text x="600" y="344" text-anchor="middle" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="0.9" font-family="Noto Sans, sans-serif" font-size="33" font-weight="700" letter-spacing="0.8">CONGRATULATIONS! YOU MADE THIS POSSIBLE!</text>

  <text x="600" y="400" text-anchor="middle" fill="#D8BE63" font-family="Noto Sans, sans-serif" font-size="24" font-weight="500">${escapeXml(subtitle)}</text>
</svg>`;
}

export async function generateMilestoneBannerBuffer(params) {
  const svg = buildMilestoneBannerSvg(params);
  const fontPath = path.join(process.cwd(), 'lib', 'fonts', 'noto-sans.ttf');
  const hasBundledFont = fs.existsSync(fontPath);

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: 1200,
    },
    font: hasBundledFont
      ? {
          fontFiles: [fontPath],
          loadSystemFonts: false,
          defaultFontFamily: 'Noto Sans',
        }
      : {
          loadSystemFonts: true,
        },
  });

  const pngData = resvg.render();
  return Buffer.from(pngData.asPng());
}
