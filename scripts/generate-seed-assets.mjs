import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(root, "public", "images");

const artwork = String.raw`
<svg width="1600" height="900" viewBox="0 0 1600 900" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="120" y1="40" x2="1480" y2="860" gradientUnits="userSpaceOnUse">
      <stop stop-color="#192A22"/>
      <stop offset="0.48" stop-color="#0B1511"/>
      <stop offset="1" stop-color="#231C40"/>
    </linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#70E2AE" stop-opacity="0.92"/>
      <stop offset="1" stop-color="#8D7BFF" stop-opacity="0.8"/>
    </linearGradient>
    <filter id="blur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="70"/></filter>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="32" stdDeviation="28" flood-color="#000" flood-opacity="0.34"/></filter>
  </defs>
  <rect width="1600" height="900" rx="48" fill="url(#bg)"/>
  <circle cx="240" cy="180" r="190" fill="#5EE0A5" fill-opacity="0.16" filter="url(#blur)"/>
  <circle cx="1390" cy="720" r="240" fill="#8A70FF" fill-opacity="0.2" filter="url(#blur)"/>
  <g opacity="0.12" stroke="#D8FBEA">
    <path d="M0 150H1600M0 300H1600M0 450H1600M0 600H1600M0 750H1600"/>
    <path d="M200 0V900M400 0V900M600 0V900M800 0V900M1000 0V900M1200 0V900M1400 0V900"/>
  </g>
  <g filter="url(#shadow)">
    <rect x="190" y="115" width="1220" height="670" rx="32" fill="#F5F7F5"/>
    <rect x="190" y="115" width="1220" height="76" rx="32" fill="#E9EEE9"/>
    <rect x="190" y="159" width="1220" height="32" fill="#E9EEE9"/>
    <circle cx="238" cy="153" r="9" fill="#FF8B85"/>
    <circle cx="270" cy="153" r="9" fill="#F6C85F"/>
    <circle cx="302" cy="153" r="9" fill="#69C793"/>
    <rect x="350" y="136" width="240" height="34" rx="17" fill="#DCE4DE"/>
    <rect x="228" y="226" width="220" height="518" rx="22" fill="#14241C"/>
    <rect x="260" y="264" width="120" height="12" rx="6" fill="#71E0AD"/>
    <rect x="260" y="311" width="154" height="10" rx="5" fill="#648074"/>
    <rect x="260" y="347" width="130" height="10" rx="5" fill="#516B60"/>
    <rect x="260" y="383" width="145" height="10" rx="5" fill="#516B60"/>
    <rect x="260" y="435" width="156" height="1" fill="#365044"/>
    <circle cx="279" cy="482" r="19" fill="#7B6CF3"/>
    <rect x="310" y="469" width="92" height="9" rx="4.5" fill="#BDD0C7"/>
    <rect x="310" y="487" width="63" height="7" rx="3.5" fill="#607A6F"/>
    <circle cx="279" cy="548" r="19" fill="#E79A5F"/>
    <rect x="310" y="535" width="80" height="9" rx="4.5" fill="#BDD0C7"/>
    <rect x="310" y="553" width="98" height="7" rx="3.5" fill="#607A6F"/>
    <rect x="492" y="226" width="874" height="95" rx="22" fill="#FFFFFF"/>
    <rect x="530" y="254" width="285" height="18" rx="9" fill="#16261E"/>
    <rect x="530" y="286" width="415" height="10" rx="5" fill="#AAB8B0"/>
    <rect x="1228" y="251" width="100" height="40" rx="20" fill="#14241C"/>
    <rect x="492" y="347" width="557" height="397" rx="22" fill="#FFFFFF"/>
    <rect x="530" y="381" width="112" height="12" rx="6" fill="#6C7B74"/>
    <rect x="530" y="418" width="465" height="96" rx="18" fill="#F0F5F1"/>
    <circle cx="568" cy="454" r="16" fill="#70DEAB"/>
    <rect x="596" y="440" width="250" height="12" rx="6" fill="#26372F"/>
    <rect x="596" y="466" width="327" height="9" rx="4.5" fill="#96A79E"/>
    <path d="M530 563H998" stroke="#E2E9E4"/>
    <circle cx="557" cy="606" r="9" fill="#7B6CF3"/>
    <rect x="580" y="598" width="315" height="12" rx="6" fill="#31433A"/>
    <rect x="580" y="625" width="382" height="9" rx="4.5" fill="#A2B0A8"/>
    <circle cx="557" cy="679" r="9" fill="#E79A5F"/>
    <rect x="580" y="671" width="270" height="12" rx="6" fill="#31433A"/>
    <rect x="580" y="698" width="339" height="9" rx="4.5" fill="#A2B0A8"/>
    <rect x="1075" y="347" width="291" height="397" rx="22" fill="#14241C"/>
    <rect x="1110" y="384" width="126" height="12" rx="6" fill="#8AA699"/>
    <rect x="1110" y="418" width="220" height="74" rx="18" fill="#23382F"/>
    <rect x="1135" y="441" width="117" height="10" rx="5" fill="#D8EEE4"/>
    <rect x="1135" y="463" width="73" height="8" rx="4" fill="#779287"/>
    <rect x="1110" y="516" width="220" height="164" rx="18" fill="#20342B"/>
    <path d="M1137 633C1174 598 1202 611 1236 560C1267 514 1297 544 1305 536" stroke="url(#glow)" stroke-width="8" stroke-linecap="round"/>
    <circle cx="1236" cy="560" r="9" fill="#70E2AE"/>
    <circle cx="1305" cy="536" r="9" fill="#8D7BFF"/>
  </g>
  <rect x="104" y="682" width="330" height="112" rx="24" fill="#FFFFFF" filter="url(#shadow)"/>
  <circle cx="153" cy="738" r="23" fill="#70E2AE"/>
  <rect x="192" y="717" width="181" height="13" rx="6.5" fill="#1A2B23"/>
  <rect x="192" y="746" width="138" height="10" rx="5" fill="#9AA9A1"/>
</svg>`;

await mkdir(outputDir, { recursive: true });

const master = sharp(Buffer.from(artwork));
await master.clone().webp({ quality: 82 }).toFile(path.join(outputDir, "hero-workspace-1600.webp"));
await master
  .clone()
  .resize(800, 450)
  .webp({ quality: 82 })
  .toFile(path.join(outputDir, "hero-workspace-800.webp"));

console.log(`Generated PagePatch seed artwork in ${outputDir}`);
