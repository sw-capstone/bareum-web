import { expect, it } from 'vitest';
import { projectPdfHighlight } from './pdfCoordinates';
it('PDF 좌상단 좌표를 확대 비율에 맞춘다', () => {
  expect(projectPdfHighlight([10, 20, 110, 40], [0, 0, 600, 800], [2, 0, 0, -2, 0, 1600])).toEqual({
    left: 20,
    top: 40,
    width: 200,
    height: 40,
  });
});
it('90도 회전된 페이지의 블록 위치를 맞춘다', () => {
  expect(projectPdfHighlight([10, 20, 110, 40], [0, 0, 600, 800], [0, 1, 1, 0, 0, 0])).toEqual({
    left: 760,
    top: 10,
    width: 20,
    height: 100,
  });
});
it('CropBox 오프셋이 있는 PDF도 본문 위치에 맞춘다', () => {
  expect(
    projectPdfHighlight([10, 20, 110, 40], [50, 50, 650, 850], [1, 0, 0, -1, -50, 850]),
  ).toEqual({ left: 10, top: 20, width: 100, height: 20 });
});
