import sharp from "sharp";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, "public", "brand");
await mkdir(out, { recursive: true });

const jobs = [
  ["mcm-icon.svg", "mcm-icon-512.png", 512, 512],
  ["mcm-icon.svg", "mcm-icon-192.png", 192, 192],
  ["mcm-icon.svg", "mcm-icon-180.png", 180, 180],
  ["mcm-primary-light.svg", "mcm-primary-light.png", 1520, 400],
  ["mcm-primary-dark.svg", "mcm-primary-dark.png", 1520, 400],
  ["mcm-social.svg", "mcm-social.png", 1200, 630],
] ;

for (const [input, output, width, height] of jobs) {
  const svg = await readFile(path.join(out, input));
  await sharp(svg).resize(width, height).png().toFile(path.join(out, output));
  console.log(`exported ${output}`);
}
