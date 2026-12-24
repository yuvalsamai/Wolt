import type { NextConfig } from "next";
import { readFileSync } from "node:fs";

// The OCR files are served from /tesseract/<version>/ (see scripts/copy-tesseract.mjs).
// The PDF reader for receipts is served from /pdfjs/<version>/ the same way.
const version = (pkg: string) => JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, "utf8")).version as string;
const tesseractVersion = version("tesseract.js");
const pdfjsVersion = version("pdfjs-dist");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_TESSERACT_VERSION: tesseractVersion, NEXT_PUBLIC_PDFJS_VERSION: pdfjsVersion },
  async headers() {
    return [
      {
        // versioned path: safe to cache for a year, so the ~7MB engine downloads once per phone
        source: "/tesseract/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/pdfjs/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
