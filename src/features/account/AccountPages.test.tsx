import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnalysisHistoryPage } from './AccountPages';

const records = [
  {
    id: 'analysis-2',
    title: '테스트 보고서',
    filename: '테스트 보고서.pdf',
    displayTitle: '테스트 보고서 (1)',
    completedAt: '2026-10-12T12:00:00.000Z',
  },
  {
    id: 'analysis-1',
    title: '테스트 보고서',
    filename: '테스트 보고서.pdf',
    displayTitle: '테스트 보고서',
    completedAt: '2026-10-11T12:00:00.000Z',
  },
];

describe('AnalysisHistoryPage', () => {
  it('동일한 보고서의 결과 리포트를 폴더 없이 각각 표시하고 한 건만 삭제한다', async () => {
    const interaction = userEvent.setup();
    const onDelete = vi.fn();
    render(<AnalysisHistoryPage records={records} onDelete={onDelete} />);

    expect(screen.getByText('테스트 보고서 (1)')).toBeInTheDocument();
    expect(screen.getByText('테스트 보고서')).toBeInTheDocument();
    expect(screen.getAllByText('결과 리포트')).toHaveLength(2);
    expect(screen.queryByText(/분석 기록 2건/)).not.toBeInTheDocument();

    await interaction.click(screen.getByRole('button', { name: '테스트 보고서 (1) 기록 삭제' }));
    expect(
      screen.getByText(
        '해당 업로드의 결과 리포트와 실패 후 다시 분석한 기록이 함께 삭제되며 복구할 수 없습니다.',
      ),
    ).toBeInTheDocument();
    await interaction.click(screen.getByRole('button', { name: '삭제하기' }));
    expect(onDelete).toHaveBeenCalledWith(records[0]);
  });
});

it('서버 페이지 이동과 리포트 열기에 선택한 기록을 전달한다', async () => {
  const onChange = vi.fn();
  const onOpen = vi.fn();
  render(
    <AnalysisHistoryPage
      records={records}
      onDelete={vi.fn()}
      onOpen={onOpen}
      onSearch={vi.fn()}
      pagination={{ page: 2, totalPages: 3, onChange }}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: '다음' }));
  expect(onChange).toHaveBeenCalledWith(3);
  await userEvent.click(screen.getByRole('button', { name: /RESULT.*테스트 보고서 \(1\)/ }));
  expect(onOpen).toHaveBeenCalledWith(records[0]);
});

it('삭제가 실패하면 확인창을 유지하고 오류를 표시한다', async () => {
  render(
    <AnalysisHistoryPage
      records={records}
      onDelete={vi.fn().mockRejectedValue(new Error('conflict'))}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: '테스트 보고서 (1) 기록 삭제' }));
  await userEvent.click(screen.getByRole('button', { name: '삭제하기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('기록을 삭제하지 못했습니다.');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});
