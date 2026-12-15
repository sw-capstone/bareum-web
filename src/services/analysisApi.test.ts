import { describe, expect, it } from 'vitest';
import { analysisApi } from './analysisApi';

describe('analysisApi document names', () => {
  it('분해된 한글 파일명을 분석 중 화면과 결과 화면에서 정상적으로 표시한다', async () => {
    const filename = '[결과] 경영지원팀_2021년 보고서.pdf';
    const file = new File(['보고서'], filename.normalize('NFD'), { type: 'application/pdf' });
    const { analysisId } = await analysisApi.start({ file, documentType: '계획 보고서' });

    expect((await analysisApi.getProgress(analysisId))?.title).toBe(filename);
    const result = await analysisApi.getResult(analysisId);
    expect(result.title).toBe(filename);
    expect(result.filename).toBe(filename);
  });
});

describe('analysisApi mock report stage', () => {
  it('결과 리포트 생성 단계가 완료되기 전에는 분석을 완료하지 않는다', async () => {
    const file = new File(['보고서'], '계획서.pdf', { type: 'application/pdf' });
    const { analysisId } = await analysisApi.start({ file, documentType: '계획 보고서' });
    let reportWasGenerating = false;

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const progress = await analysisApi.getProgress(analysisId);
      if (!progress) throw new Error('상태가 없습니다');
      const reportStage = progress.checks?.find((check) => check.id === 'report-generation');
      if (reportStage?.status === 'processing') {
        reportWasGenerating = true;
        expect(progress.status).toBe('processing');
      }
      if (progress.status === 'completed') {
        expect(reportWasGenerating).toBe(true);
        expect(reportStage?.status).toBe('completed');
        return;
      }
    }

    throw new Error('Mock 분석이 완료되지 않았습니다.');
  });
});
