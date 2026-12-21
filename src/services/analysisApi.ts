import { env } from '../config/env';
import { sampleResult } from '../mocks/analysis';
import type { AnalysisResult } from '../types';
import { type AnalysisProgress } from './contracts';
import { serverAnalysisApi, serverRequest } from './serverAnalysisApi';

export interface AnalysisRequest {
  file: File;
  documentType: string;
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(timer);
      reject(new DOMException('요청이 취소되었습니다.', 'AbortError'));
    });
  });

let mockProgress = 0;
let mockTitle = sampleResult.title;
let mockFilename = sampleResult.filename;
const mockCheckLabels = ['구조', '규정', '표현', '정합성', '수정안', '점수', '결과 리포트 생성'];

function createMockChecks(progress: number) {
  const completedCount = Math.floor((progress / 100) * mockCheckLabels.length);
  return mockCheckLabels.map((label, index) => ({
    id: label === '결과 리포트 생성' ? 'report-generation' : label,
    label,
    status: (index < completedCount
      ? 'completed'
      : index === completedCount && progress < 100
        ? 'processing'
        : 'pending') as 'completed' | 'processing' | 'pending',
  }));
}

export const analysisApi = {
  async start(input: AnalysisRequest, signal?: AbortSignal) {
    if (!env.hasApiCapability('analysis')) {
      mockProgress = 0;
      mockTitle = input.file.name.normalize('NFC');
      mockFilename = input.file.name.normalize('NFC');
      await wait(250, signal);
      return { analysisId: 'analysis-demo' };
    }

    return serverAnalysisApi.start(input, signal);
  },

  async getProgress(
    id: string,
    signal?: AbortSignal,
    afterVersion?: number,
  ): Promise<AnalysisProgress | undefined> {
    if (!env.hasApiCapability('analysis')) {
      await wait(180, signal);
      mockProgress = Math.min(100, mockProgress + (mockProgress >= 84 ? 4 : 12));
      const checks = createMockChecks(mockProgress);
      return {
        status: mockProgress >= 100 ? 'completed' : 'processing',
        progress: mockProgress,
        step: checks.find((check) => check.status === 'processing')?.label ?? '분석 완료',
        title: mockTitle,
        filename: mockFilename,
        documentType: '계획 보고서',
        checks,
      };
    }
    return serverAnalysisApi.progress(id, afterVersion, signal);
  },

  async getResult(id: string, signal?: AbortSignal): Promise<AnalysisResult> {
    if (!env.hasApiCapability('analysis')) {
      await wait(200, signal);
      return { ...structuredClone(sampleResult), title: mockTitle, filename: mockFilename };
    }
    return serverAnalysisApi.result(id, signal);
  },

  async cancel(id: string, signal?: AbortSignal) {
    if (!env.hasApiCapability('analysis')) {
      await wait(180, signal);
      return;
    }
    await serverRequest<void>(`/analyses/${id}/cancel`, { method: 'POST' }, signal);
  },

  async retry(id: string, signal?: AbortSignal) {
    if (!env.hasApiCapability('analysis')) {
      mockProgress = 0;
      await wait(180, signal);
      return { analysisId: id };
    }
    return serverAnalysisApi.retry(id, signal);
  },
};
