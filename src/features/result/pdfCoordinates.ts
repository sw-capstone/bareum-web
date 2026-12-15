import type { PdfHighlight } from '../../types';

/** Convert unrotated top-left PDF points through PDF.js's crop/rotation/zoom transform. */
export function projectPdfHighlight(
  bbox: PdfHighlight['bbox'],
  pageView: number[],
  transform: number[],
) {
  const [a, b, c, d, e, f] = transform;
  const points = [
    [bbox[0], bbox[1]],
    [bbox[2], bbox[1]],
    [bbox[0], bbox[3]],
    [bbox[2], bbox[3]],
  ].map(([x, y]) => {
    const pdfX = pageView[0] + x;
    const pdfY = pageView[3] - y;
    return [a * pdfX + c * pdfY + e, b * pdfX + d * pdfY + f];
  });
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}
