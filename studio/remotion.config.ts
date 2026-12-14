import { existsSync } from "node:fs";
import { Config } from "@remotion/cli/config";

// 3D frames are rendered with WebGL in headless Chromium. "swangle" (SwiftShader via ANGLE)
// works on GPU-less cloud machines; switch to "angle" on a workstation with a GPU.
Config.setChromiumOpenGlRenderer("swangle");
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setCodec("h264");
Config.setCrf(16);
Config.setPixelFormat("yuv420p");
Config.setOverwriteOutput(true);

// Use a locally installed headless Chromium when available (offline/cloud machines),
// otherwise Remotion downloads its own. Override with REMOTION_BROWSER=/path/to/chrome.
const localBrowsers = [
  process.env.REMOTION_BROWSER,
  "/opt/pw-browsers/chromium_headless_shell",
  "/opt/pw-browsers/chromium",
].filter((p): p is string => Boolean(p));
const browser = localBrowsers.find((p) => existsSync(p));
if (browser) {
  Config.setBrowserExecutable(browser);
}
