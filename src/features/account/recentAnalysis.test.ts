import { beforeEach, describe, expect, it } from 'vitest';
import {
  completeAnalysis,
  deleteAnalysisRecord,
  getAnalysisRecords,
  getRecentAnalysis,
  setRecentAnalysis,
} from './recentAnalysis';

describe('analysis completion state', () => {
  beforeEach(() => sessionStorage.clear());

  it('진행 중인 분석은 기록에 표시하지 않는다', () => {
    setRecentAnalysis({ id: 'analysis-1', status: 'analyzing' });

    expect(getRecentAnalysis()).toEqual({ id: 'analysis-1', status: 'analyzing' });
    expect(getAnalysisRecords()).toEqual([]);
  });

  it('분석과 리포트 생성 완료 후 기록을 한 번만 저장한다', () => {
    setRecentAnalysis({ id: 'analysis-1', status: 'analyzing' });
    completeAnalysis({
      id: 'analysis-1',
      title: '테스트 보고서',
      filename: 'test.pdf',
      completedAt: '2026-10-11T12:00:00.000Z',
    });

    expect(getRecentAnalysis()).toEqual({ id: 'analysis-1', status: 'result' });
    expect(getAnalysisRecords()).toHaveLength(1);
    expect(getAnalysisRecords()[0].title).toBe('테스트 보고서');
    completeAnalysis({
      id: 'analysis-1',
      title: '다른 제목',
      filename: 'other.pdf',
      completedAt: '2026-10-12T12:00:00.000Z',
    });
    expect(getAnalysisRecords()).toHaveLength(1);
    expect(getAnalysisRecords()[0].title).toBe('테스트 보고서');
  });

  it('같은 이름의 보고서를 다시 분석하면 개별 기록에 순서대로 이름을 붙인다', () => {
    completeAnalysis({
      id: 'analysis-1',
      title: '테스트 보고서',
      filename: 'test.pdf',
      completedAt: '2026-10-11T12:00:00.000Z',
    });
    completeAnalysis({
      id: 'analysis-2',
      title: '테스트 보고서',
      filename: 'test-v2.pdf',
      completedAt: '2026-10-12T12:00:00.000Z',
    });

    expect(getAnalysisRecords().map((record) => record.displayTitle)).toEqual([
      '테스트 보고서 (1)',
      '테스트 보고서',
    ]);
  });

  it('이름이 같은 기록을 삭제해도 나머지는 유지하고 다음 분석에 새 번호를 붙인다', () => {
    completeAnalysis({
      id: 'analysis-1',
      title: '테스트 보고서',
      filename: 'test.pdf',
      completedAt: '2026-10-11T12:00:00.000Z',
    });
    completeAnalysis({
      id: 'analysis-2',
      title: '테스트 보고서',
      filename: 'test.pdf',
      completedAt: '2026-10-12T12:00:00.000Z',
    });

    deleteAnalysisRecord('analysis-1');
    expect(getAnalysisRecords().map((record) => record.id)).toEqual(['analysis-2']);
    expect(getAnalysisRecords()[0].displayTitle).toBe('테스트 보고서 (1)');

    completeAnalysis({
      id: 'analysis-3',
      title: '테스트 보고서',
      filename: 'test.pdf',
      completedAt: '2026-10-13T12:00:00.000Z',
    });
    expect(getAnalysisRecords().map((record) => record.displayTitle)).toEqual([
      '테스트 보고서 (2)',
      '테스트 보고서 (1)',
    ]);
  });

  it('기존 폴더형 기록도 각각 이름을 붙여 읽을 수 있다', () => {
    sessionStorage.setItem(
      'bareum:analysis-records',
      JSON.stringify([
        {
          id: 'analysis-2',
          title: '테스트 보고서',
          filename: 'test.pdf',
          completedAt: '2026-10-12T12:00:00.000Z',
        },
        {
          id: 'analysis-1',
          title: '테스트 보고서',
          filename: 'test.pdf',
          completedAt: '2026-10-11T12:00:00.000Z',
        },
      ]),
    );
    expect(getAnalysisRecords().map((record) => record.displayTitle)).toEqual([
      '테스트 보고서 (1)',
      '테스트 보고서',
    ]);
    expect(
      JSON.parse(sessionStorage.getItem('bareum:analysis-records') ?? '[]')[0].displayTitle,
    ).toBe('테스트 보고서 (1)');
  });
});
