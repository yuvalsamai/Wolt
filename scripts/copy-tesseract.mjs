// Copies the free OCR engine (tesseract.js) into public/tesseract so the site serves it itself.
import { cpSync, mkdirSync } from "node:fs";

const out = "public/tesseract";
mkdirSync(`${out}/core`, { recursive: true });
mkdirSync(`${out}/lang`, { recursive: true });
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
for (const v of ["", "-simd", "-relaxedsimd"]) {
  cpSync(`node_modules/tesseract.js-core/tesseract-core${v}-lstm.wasm.js`, `${out}/core/tesseract-core${v}-lstm.wasm.js`);
}
for (const l of ["heb", "eng"]) {
  cpSync(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, `${out}/lang/${l}.traineddata.gz`);
}
