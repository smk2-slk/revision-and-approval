import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, degrees } from 'pdf-lib';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const PLANT_HEAD_STAMP_URL = './assets/plant-head-stamp.png';

/**
 * Normalized placement relative to rendered Page 1 dimensions (top-left origin, 0..1).
 * - `x`: left edge of stamp / pageWidth
 * - `y`: top edge of stamp / pageHeight
 * - `widthRatio`: stamp width / pageWidth (height preserves natural aspect ratio of stamp PNG)
 */
export interface NormalizedStampPlacement {
  x: number;
  y: number;
  widthRatio: number;
}

export interface StampPreviewResult {
  dataUrl: string;
  canvasWidth: number;
  canvasHeight: number;
  pageWidthPt: number;
  pageHeightPt: number;
  stampAspect: number; // height / width of stamp PNG
  detected: boolean;
  placement: NormalizedStampPlacement;
}

let cachedStampPngBytes: Uint8Array | null = null;
let cachedStampAspect = 515 / 520;

async function fetchStampPng(): Promise<{ bytes: Uint8Array; aspect: number }> {
  if (cachedStampPngBytes) {
    return { bytes: cachedStampPngBytes, aspect: cachedStampAspect };
  }
  const res = await fetch(PLANT_HEAD_STAMP_URL);
  if (!res.ok) {
    throw new Error('Gagal memuat gambar stempel Plant Head.');
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // Measure actual aspect ratio cleanly via Image
  try {
    const img = new Image();
    const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Invalid stamp image'));
      img.src = blobUrl;
    });
    URL.revokeObjectURL(blobUrl);
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      cachedStampAspect = img.naturalHeight / img.naturalWidth;
    }
  } catch {
    cachedStampAspect = 515 / 520;
  }

  cachedStampPngBytes = bytes;
  return { bytes, aspect: cachedStampAspect };
}

/**
 * Detects the distinctive bright yellow pentagon shield of the Kementerian ESDM logo
 * on Page 1 of the cover PDF and computes the Plant Head stamp placement immediately
 * to the right of the ESDM logo (matching the user's approved reference cover).
 */
function detectEsdmShieldAndPlacement(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stampAspect: number
): { detected: boolean; placement: NormalizedStampPlacement } {
  const imageData = ctx.getImageData(0, 0, width, height);
  const { data } = imageData;

  const cellSize = 4;
  const cols = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const cellHits = new Uint16Array(cols * rows);

  // Scan page for saturated ESDM shield yellow pixels
  for (let y = 0; y < height; y++) {
    const rowOff = Math.floor(y / cellSize) * cols;
    const yOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = yOff + x * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a > 120 && r > 190 && g > 170 && b < 105 && r - b > 115 && g - b > 95) {
        cellHits[rowOff + Math.floor(x / cellSize)]++;
      }
    }
  }

  // Mark cells with meaningful yellow density
  const active = new Uint8Array(cols * rows);
  for (let idx = 0; idx < cellHits.length; idx++) {
    if (cellHits[idx] >= 3) active[idx] = 1;
  }

  // Connected-component clustering bridging up to 2 empty cells (joins the 4 quadrants
  // of the ESDM yellow shield across its black interior dividing cross).
  const visited = new Uint8Array(cols * rows);
  interface Cluster {
    minC: number;
    maxC: number;
    minR: number;
    maxR: number;
    pixels: number;
  }
  const candidates: Cluster[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const start = r * cols + c;
      if (!active[start] || visited[start]) continue;

      const queue: number[] = [start];
      visited[start] = 1;
      let minC = c;
      let maxC = c;
      let minR = r;
      let maxR = r;
      let pixels = 0;

      while (queue.length > 0) {
        const cur = queue.pop()!;
        const cr = Math.floor(cur / cols);
        const cc = cur % cols;
        pixels += cellHits[cur];
        if (cc < minC) minC = cc;
        if (cc > maxC) maxC = cc;
        if (cr < minR) minR = cr;
        if (cr > maxR) maxR = cr;

        for (let dr = -2; dr <= 2; dr++) {
          const nr = cr + dr;
          if (nr < 0 || nr >= rows) continue;
          for (let dc = -2; dc <= 2; dc++) {
            const nc = cc + dc;
            if (nc < 0 || nc >= cols) continue;
            const nIdx = nr * cols + nc;
            if (active[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      const bw = (maxC - minC + 1) * cellSize;
      const bh = (maxR - minR + 1) * cellSize;
      const aspect = bw / Math.max(1, bh);
      // Filter for a dense roughly square shield icon (not tiny dots or wide banner bars)
      const isLogoSized =
        bw >= width * 0.032 &&
        bw <= width * 0.18 &&
        bh >= height * 0.022 &&
        bh <= height * 0.14 &&
        aspect >= 0.6 &&
        aspect <= 1.6;
      const fillRatio = pixels / Math.max(1, bw * bh);
      if (isLogoSized && fillRatio >= 0.18) {
        candidates.push({ minC, maxC, minR, maxR, pixels });
      }
    }
  }

  // Prefer the rightmost-lowest-largest cluster in the middle/lower cover area (logo strip)
  const coverCandidates = candidates.filter((cl) => (cl.minR * cellSize) / height >= 0.28);
  const pool = coverCandidates.length > 0 ? coverCandidates : candidates;

  if (pool.length > 0) {
    pool.sort((a, b) => {
      // Score blends dense yellow area with position near the right end of the logo strip
      const scoreA = a.pixels * (1 + (a.minC / cols) * 0.45);
      const scoreB = b.pixels * (1 + (b.minC / cols) * 0.45);
      return scoreB - scoreA;
    });
    const best = pool[0];
    const shieldLeft = best.minC * cellSize;
    const shieldTop = best.minR * cellSize;
    const shieldRight = (best.maxC + 1) * cellSize;
    const shieldBottom = (best.maxR + 1) * cellSize;
    const shieldW = shieldRight - shieldLeft;
    const shieldH = shieldBottom - shieldTop;

    // Ratios measured directly from the approved reference cover image:
    // stampSize ≈ shieldH * 2.65, stampLeft ≈ shieldLeft + shieldW * 3.25,
    // stampBottom ≈ shieldBottom + shieldH * 0.17
    const stampWidthPx = Math.min(width * 0.24, Math.max(width * 0.11, shieldH * 2.65));
    const stampHeightPx = stampWidthPx * stampAspect;
    let stampLeftPx = shieldLeft + shieldW * 3.25;
    let stampBottomPx = shieldBottom + shieldH * 0.17;
    let stampTopPx = stampBottomPx - stampHeightPx;

    const padX = width * 0.03;
    const padY = height * 0.03;
    if (stampLeftPx + stampWidthPx > width - padX) {
      stampLeftPx = width - stampWidthPx - padX;
    }
    if (stampLeftPx < padX) stampLeftPx = padX;
    if (stampTopPx < padY) stampTopPx = padY;
    if (stampTopPx + stampHeightPx > height - padY) {
      stampTopPx = height - stampHeightPx - padY;
    }

    return {
      detected: true,
      placement: {
        x: stampLeftPx / width,
        y: stampTopPx / height,
        widthRatio: stampWidthPx / width,
      },
    };
  }

  // Safe fallback placement (right side of logo strip, just above revision table)
  return {
    detected: false,
    placement: {
      x: 0.67,
      y: 0.615,
      widthRatio: 0.155,
    },
  };
}

/**
 * Renders Page 1 of the PDF into a preview image and auto-detects the Kementerian ESDM logo
 * position to suggest exact Plant Head stamp coordinates.
 */
export async function renderPdfFirstPagePreview(pdfBlob: Blob): Promise<StampPreviewResult> {
  const [{ aspect }, buffer] = await Promise.all([fetchStampPng(), pdfBlob.arrayBuffer()]);

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;
  try {
    const page = await pdfDoc.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });
    const targetWidth = 720;
    const scale = targetWidth / baseVp.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, viewport }).promise;
    const { detected, placement } = detectEsdmShieldAndPlacement(
      ctx,
      canvas.width,
      canvas.height,
      aspect
    );
    const dataUrl = canvas.toDataURL('image/png');
    page.cleanup();

    return {
      dataUrl,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      pageWidthPt: baseVp.width,
      pageHeightPt: baseVp.height,
      stampAspect: aspect,
      detected,
      placement,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Embeds the transparent Plant Head REVIEWED stamp PNG directly onto Page 1 of the PDF
 * using pdf-lib, preserving all original text, tables, fonts, vectors, and subsequent pages.
 */
export async function applyStampToPdf(
  pdfBlob: Blob,
  placement: NormalizedStampPlacement
): Promise<Blob> {
  const [{ bytes: stampBytes, aspect }, pdfBuffer] = await Promise.all([
    fetchStampPng(),
    pdfBlob.arrayBuffer(),
  ]);

  const pdfDoc = await PDFDocument.load(pdfBuffer);
  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    throw new Error('File PDF tidak memiliki halaman.');
  }

  const page = pages[0];
  const stampImage = await pdfDoc.embedPng(stampBytes);

  const rotationDeg = ((page.getRotation().angle % 360) + 360) % 360;
  const box = page.getCropBox();
  const originX = box.x;
  const originY = box.y;
  const rawW = box.width;
  const rawH = box.height;
  const isSwapped = rotationDeg === 90 || rotationDeg === 270;
  const viewW = isSwapped ? rawH : rawW;
  const viewH = isSwapped ? rawW : rawH;

  const drawW = viewW * placement.widthRatio;
  const drawH = drawW * aspect;
  const leftView = viewW * placement.x;
  const topView = viewH * placement.y;
  const bottomView = viewH - topView - drawH;

  if (rotationDeg === 0) {
    page.drawImage(stampImage, {
      x: originX + leftView,
      y: originY + bottomView,
      width: drawW,
      height: drawH,
    });
  } else if (rotationDeg === 90) {
    page.drawImage(stampImage, {
      x: originX + rawW - bottomView,
      y: originY + leftView,
      width: drawW,
      height: drawH,
      rotate: degrees(90),
    });
  } else if (rotationDeg === 180) {
    page.drawImage(stampImage, {
      x: originX + rawW - leftView,
      y: originY + rawH - bottomView,
      width: drawW,
      height: drawH,
      rotate: degrees(180),
    });
  } else {
    page.drawImage(stampImage, {
      x: originX + bottomView,
      y: originY + rawH - leftView,
      width: drawW,
      height: drawH,
      rotate: degrees(270),
    });
  }

  const outBytes = await pdfDoc.save();
  const copy = new Uint8Array(outBytes.byteLength);
  copy.set(outBytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}
