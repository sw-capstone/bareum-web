import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/env', () => ({ env: { hasApiCapability: () => true } }));
vi.mock('../../services/serverAnalysisApi', () => ({
  serverAnalysisApi: { upload: vi.fn() },
}));
import { serverAnalysisApi } from '../../services/serverAnalysisApi';
import { UploadPage } from './UploadPage';

describe('실제 업로드 화면', () => {
  it('파일 선택 시 업로드하고 완료 후 별도 요청으로 분석을 시작한다', async () => {
    let finish!: (value: Awaited<ReturnType<typeof serverAnalysisApi.upload>>) => void;
    vi.mocked(serverAnalysisApi.upload).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }) as ReturnType<typeof serverAnalysisApi.upload>,
    );
    const onAnalyze = vi.fn();
    const { container } = render(<UploadPage onAnalyze={onAnalyze} />);
    const file = new File(['pdf'], '보고서.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    expect(container.querySelector('.file-status')).toHaveClass('processing');
    expect(container.querySelector('.file-status')).toHaveTextContent('문서 업로드 중');
    expect(screen.getByRole('button', { name: '문서 업로드 중…' })).toBeDisabled();
    expect(serverAnalysisApi.upload).toHaveBeenCalledTimes(1);

    await act(async () =>
      finish({ reportId: '42', filename: '보고서 (1).docx', parseStatus: 'SUCCEEDED' }),
    );
    await waitFor(() =>
      expect(container.querySelector('.file-status')).toHaveTextContent('업로드 완료'),
    );
    expect(screen.getByRole('button', { name: '분석 시작' })).toBeEnabled();
    expect(onAnalyze).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '변환된 PDF 보기' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '분석 시작' }));
    expect(onAnalyze).toHaveBeenCalledWith({ file, documentType: '계획 보고서' });
  });
});
