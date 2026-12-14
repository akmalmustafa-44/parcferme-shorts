import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

/** Bundled fonts (copied from @fontsource into public/fonts) so renders never hit the network. */
const FONTS: { family: string; file: string; weight: string; style?: string }[] = [
  { family: "Titillium Web", file: "fonts/titillium-web-latin-600-normal.woff2", weight: "600" },
  { family: "Titillium Web", file: "fonts/titillium-web-latin-700-normal.woff2", weight: "700" },
  { family: "Titillium Web", file: "fonts/titillium-web-latin-900-normal.woff2", weight: "900" },
  { family: "Inter", file: "fonts/inter-latin-600-normal.woff2", weight: "600" },
  { family: "Inter", file: "fonts/inter-latin-800-normal.woff2", weight: "800" },
];

let loaded: Promise<unknown> | null = null;
export const ensureFonts = () => {
  if (!loaded) {
    loaded = Promise.all(
      FONTS.map((f) => loadFont({ family: f.family, url: staticFile(f.file), weight: f.weight, style: f.style ?? "normal" })),
    );
  }
  return loaded;
};
