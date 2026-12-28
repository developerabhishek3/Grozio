/**
 * Builds the iPhone startup images from public/splash/art.webp and public/splash/logo.svg.
 * Run after changing either file: node --import tsx scripts/build-splash.ts
 * The layout matches .app-splash in src/app/globals.css.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { SPLASH_BACKGROUND, SPLASH_SCREENS, splashFile } from "../src/lib/splash-screens";

const dir = path.join(process.cwd(), "public/splash");
const logoSvg = readFileSync(path.join(dir, "logo.svg"));

async function main() {
  for (const [cssWidth, cssHeight, ratio] of SPLASH_SCREENS) {
    const width = cssWidth * ratio;
    const height = cssHeight * ratio;
    const art = await sharp(path.join(dir, "art.webp")).resize({ width }).toBuffer({ resolveWithObject: true });
    // Centre the logo in the space between the status bar and the top of the cap.
    const spaceTop = height * 0.03;
    const space = height - width * 1.295 - spaceTop;
    const logoHeight = Math.round(Math.min(space * 0.8, width * 0.5));
    const logo = await sharp(logoSvg, { density: 300 }).resize({ height: logoHeight }).png().toBuffer({ resolveWithObject: true });

    const file = splashFile(cssWidth, cssHeight, ratio);
    const out = await sharp({ create: { width, height, channels: 3, background: SPLASH_BACKGROUND } })
      .composite([
        { input: art.data, left: 0, top: height - art.info.height },
        { input: logo.data, left: Math.round((width - logo.info.width) / 2), top: Math.round(spaceTop + (space - logoHeight) / 2) },
      ])
      .png({ palette: true, quality: 90, dither: 1, effort: 10 })
      .toFile(path.join(dir, file));
    console.log(file, `${Math.round(out.size / 1024)} KB`);
  }
}

void main();
