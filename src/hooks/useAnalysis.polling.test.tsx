import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('../config/env', () => ({ env: { hasApiCapability: () => true } }));
import { analysisApi } from '../services/analysisApi';
import { useAnalysisProgress } from './useAnalysis';
afterEach(() => vi.restoreAllMocks());
it('204 이후에도 같은 버전으로 대기하고 최종 상태가 되면 조회를 멈춘다', async () => {
  const getProgress = vi
    .spyOn(analysisApi, 'getProgress')
    .mockResolvedValueOnce({ status: 'processing', version: 4, progress: 50, step: '표현' })
    .mockResolvedValueOnce(undefined)
    .mockResolvedValue({
      status: 'report_failed',
      version: 5,
      progress: 86,
      step: '결과 리포트 생성 실패',
    });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  const { result, unmount } = renderHook(() => useAnalysisProgress('9'), { wrapper });
  await waitFor(() => expect(result.current.data?.status).toBe('report_failed'));
  expect(getProgress.mock.calls.map((call) => call[2])).toEqual([undefined, 4, 4]);
  unmount();
  client.clear();
});
it('화면을 떠나면 진행 상태 조회의 AbortSignal을 취소한다', async () => {
  let signal: AbortSignal | undefined;
  vi.spyOn(analysisApi, 'getProgress').mockImplementation((_id, nextSignal) => {
    signal = nextSignal;
    return new Promise((_resolve, reject) =>
      nextSignal?.addEventListener('abort', () =>
        reject(new DOMException('cancelled', 'AbortError')),
      ),
    );
  });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  const { unmount } = renderHook(() => useAnalysisProgress('9'), { wrapper });
  await waitFor(() => expect(signal).toBeDefined());
  unmount();
  expect(signal?.aborted).toBe(true);
  client.clear();
});
