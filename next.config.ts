import type { NextConfig } from "next";
import { readFileSync } from "node:fs";

// The OCR files are served from /tesseract/<version>/ (see scripts/copy-tesseract.mjs).
const tesseractVersion = JSON.parse(readFileSync("node_modules/tesseract.js/package.json", "utf8")).version as string;

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_TESSERACT_VERSION: tesseractVersion },
  async headers() {
    return [
      {
        // versioned path: safe to cache for a year, so the ~7MB engine downloads once per phone
        source: "/tesseract/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
