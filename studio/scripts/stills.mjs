// Render several preview stills from one bundle:
//   node scripts/stills.mjs <outDir> <frame> [frame...] [--scale=0.5] [--safe]
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const outDir = args[0];
const frames = args.slice(1).filter((a) => !a.startsWith("--")).map(Number);
const scale = Number((args.find((a) => a.startsWith("--scale=")) ?? "--scale=0.5").split("=")[1]);
const safe = args.includes("--safe");
mkdirSync(outDir, { recursive: true });

const browserExecutable =
  [process.env.REMOTION_BROWSER, "/opt/pw-browsers/chromium_headless_shell", "/opt/pw-browsers/chromium"].find(
    (p) => p && existsSync(p),
  ) ?? null;

const serveUrl = await bundle({ entryPoint: path.join(here, "..", "src", "index.ts") });
const inputProps = safe ? { debugSafeZones: true } : {};
const composition = await selectComposition({ serveUrl, id: "Explainer", inputProps, browserExecutable });
const props = { ...composition.defaultProps, ...inputProps };
for (const frame of frames) {
  const t0 = Date.now();
  const output = path.join(outDir, `f${String(frame).padStart(4, "0")}.png`);
  await renderStill({
    serveUrl,
    composition: { ...composition, props },
    inputProps: props,
    frame,
    output,
    scale,
    browserExecutable,
    chromiumOptions: { gl: "swangle" },
  });
  console.log(`frame ${frame} -> ${output} (${Date.now() - t0} ms)`);
}
