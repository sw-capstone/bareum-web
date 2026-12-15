import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../config/env', () => ({
  env: { hasApiCapability: () => true },
}));
vi.mock('../services/serverAnalysisApi', () => ({
  serverAnalysisApi: { upload: vi.fn() },
}));

import { serverAnalysisApi } from '../services/serverAnalysisApi';
import { useDocumentUpload } from './useDocumentUpload';

const fileList = (file: File) => ({ 0: file, length: 1, item: () => file }) as unknown as FileList;

describe('실제 문서 업로드 흐름', () => {
  it('파일 선택 즉시 업로드하고 서버가 변환을 완료해야 분석을 허용한다', async () => {
    let finish!: (value: Awaited<ReturnType<typeof serverAnalysisApi.upload>>) => void;
    vi.mocked(serverAnalysisApi.upload).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }) as ReturnType<typeof serverAnalysisApi.upload>,
    );
    const { result } = renderHook(() => useDocumentUpload());
    const file = new File(['pdf'], '보고서.pdf', { type: 'application/pdf' });

    act(() => result.current.selectFile(fileList(file)));
    expect(serverAnalysisApi.upload).toHaveBeenCalledWith(
      { file, documentType: '계획 보고서' },
      expect.any(AbortSignal),
    );
    expect(result.current.state.fileStatus).toBe('processing');
    expect(result.current.isValid).toBe(false);

    await act(async () =>
      finish({ reportId: '12', filename: '보고서 (1).pdf', parseStatus: 'SUCCEEDED' }),
    );
    expect(result.current.state.uploadedReport).toEqual({
      reportId: '12',
      filename: '보고서 (1).pdf',
    });
    expect(result.current.isValid).toBe(true);
  });

  it('업로드 실패는 시작을 막고 재시도 후 완료된다', async () => {
    vi.mocked(serverAnalysisApi.upload)
      .mockRejectedValueOnce(new Error('변환 실패'))
      .mockResolvedValueOnce({ reportId: '13', filename: '보고서.pdf', parseStatus: 'SUCCEEDED' });
    const { result } = renderHook(() => useDocumentUpload());
    const file = new File(['pdf'], '보고서.pdf', { type: 'application/pdf' });

    await act(async () => result.current.selectFile(fileList(file)));
    expect(result.current.state.fileStatus).toBe('failed');
    expect(result.current.state.fileError).toBe('변환 실패');
    expect(result.current.isValid).toBe(false);

    await act(async () => result.current.retryUpload());
    expect(result.current.state.fileStatus).toBe('completed');
    expect(result.current.isValid).toBe(true);
  });
});
