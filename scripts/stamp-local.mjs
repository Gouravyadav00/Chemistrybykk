// Smoke-test runner mirroring lib/pdfWatermark.ts. Use this to preview output
// before deploying.  Usage:  node scripts/stamp-local.mjs <in.pdf> [out.pdf]

import { promises as fs } from "node:fs";
import path from "node:path";
import {
  PDFDocument,
  PDFDict,
  PDFName,
  degrees,
  drawImage,
} from "pdf-lib";

const WATERMARK_WIDTH_RATIO = 0.68;
const MULTIPLY_GS_KEY = "GsMult";

function ensureMultiplyState(page) {
  const Resources = page.node.normalizedEntries().Resources;
  let ExtGState = Resources.lookup(PDFName.of("ExtGState"), PDFDict);
  if (!ExtGState) {
    ExtGState = page.doc.context.obj({});
    Resources.set(PDFName.of("ExtGState"), ExtGState);
  }
  if (!ExtGState.get(PDFName.of(MULTIPLY_GS_KEY))) {
    ExtGState.set(
      PDFName.of(MULTIPLY_GS_KEY),
      page.doc.context.obj({
        Type: "ExtGState",
        BM: "Multiply",
        ca: 1.0,
        CA: 1.0,
      }),
    );
  }
  return MULTIPLY_GS_KEY;
}

async function stampPdf(pdfBytes) {
  const watermark = await fs.readFile(
    path.join(process.cwd(), "public", "images", "watermark.png"),
  );

  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  const watermarkImg = await doc.embedPng(watermark);

  for (const page of doc.getPages()) {
    const { width: pw, height: ph } = page.getSize();

    const gsKey = ensureMultiplyState(page);
    const wmXObjName = page.node.newXObject("WMimg", watermarkImg.ref);

    const wmW = pw * WATERMARK_WIDTH_RATIO;
    const wmH = wmW * (watermarkImg.height / watermarkImg.width);

    page.pushOperators(
      ...drawImage(wmXObjName, {
        x: (pw - wmW) / 2,
        y: (ph - wmH) / 2,
        width: wmW,
        height: wmH,
        rotate: degrees(0),
        xSkew: degrees(0),
        ySkew: degrees(0),
        graphicsState: gsKey,
      }),
    );
  }

  return doc.save({ useObjectStreams: true });
}

const input = process.argv[2];
const output = process.argv[3] ?? input?.replace(/\.pdf$/i, "-stamped.pdf");
if (!input) {
  console.error("Usage: node scripts/stamp-local.mjs <input.pdf> [output.pdf]");
  process.exit(1);
}

const t0 = Date.now();
const inputBytes = await fs.readFile(input);
const stamped = await stampPdf(inputBytes);
await fs.writeFile(output, stamped);
const ms = Date.now() - t0;
const pageCount = (await PDFDocument.load(inputBytes)).getPageCount();
console.log(`Stamped ${pageCount} page(s) in ${ms}ms`);
console.log(`  input:  ${input}  (${inputBytes.byteLength.toLocaleString()} bytes)`);
console.log(`  output: ${output}  (${stamped.byteLength.toLocaleString()} bytes)`);
