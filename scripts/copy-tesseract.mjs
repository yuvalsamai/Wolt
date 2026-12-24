// Copies the free OCR engine (tesseract.js) into public/tesseract/<version>/ so the site serves it itself.
// The version is in the path, so the files can be cached forever (browser + service worker)
// and an upgrade simply uses new URLs.
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";

const version = JSON.parse(readFileSync("node_modules/tesseract.js/package.json", "utf8")).version;
rmSync("public/tesseract", { recursive: true, force: true });
const out = `public/tesseract/${version}`;
mkdirSync(`${out}/core`, { recursive: true });
mkdirSync(`${out}/lang`, { recursive: true });
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
for (const v of ["", "-simd", "-relaxedsimd"]) {
  cpSync(`node_modules/tesseract.js-core/tesseract-core${v}-lstm.wasm.js`, `${out}/core/tesseract-core${v}-lstm.wasm.js`);
}
for (const l of ["heb", "eng"]) {
  cpSync(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, `${out}/lang/${l}.traineddata.gz`);
}
