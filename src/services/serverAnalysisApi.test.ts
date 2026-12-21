import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../config/env', () => ({
  env: { apiBaseUrl: '/api/v1', authApiBaseUrl: '/api/v1', hasApiCapability: () => true },
}));
import { serverAnalysisApi, detailToIssue } from './serverAnalysisApi';
import { setAccessToken } from './httpClient';
import { serverIssueDetailSchema } from './contracts';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const status = {
  analysisId: 9,
  status: 'PROCESSING',
  version: 3,
  progress: 14,
  failureCode: null,
  failureReason: null,
  canRetryAnalysis: false,
  steps: [{ stepCode: 'STRUCTURE', status: 'SUCCEEDED', failureCode: null, failureReason: null }],
};
const detail = {
  groupId: 5,
  analysisId: 9,
  scope: 'SENTENCE',
  originalText: '원문',
  sourceLocation: null,
  pdfHighlights: [],
  suggestion: null,
  issues: [
    {
      issueId: 1,
      areaCode: 'STRUCTURE',
      severity: 'HIGH',
      title: '문제 1',
      reason: '판정 이유 1',
      reviewGuidance: null,
      evidences: [],
    },
    {
      issueId: 2,
      areaCode: 'REGULATION',
      severity: 'UNDETERMINED',
      title: '문제 2',
      reason: '판정 이유 2',
      reviewGuidance: '지침 확인',
      evidences: [],
    },
  ],
};
beforeEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  setAccessToken('access');
});
describe('보고서·분석 공개 API 계약', () => {
  it('파일을 먼저 접수하고 서버 filename과 reportId로 분석을 시작한다', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        json({ reportId: 12, filename: '보고서 (1).pdf', parseStatus: 'SUCCEEDED' }, 201),
      )
      .mockResolvedValueOnce(json({ analysisId: 9 }, 202));
    const input = {
      file: new File(['pdf'], '보고서.pdf'),
      documentType: '계획 보고서',
    };
    expect(await serverAnalysisApi.upload(input)).toMatchObject({
      reportId: '12',
      filename: '보고서 (1).pdf',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const result = await serverAnalysisApi.start(input);
    expect(result).toEqual({ analysisId: '9', reportId: '12', filename: '보고서 (1).pdf' });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/reports',
      '/api/v1/analyses',
    ]);
    expect((fetchMock.mock.calls[0][1]?.body as FormData).get('reportType')).toBe('PLAN');
    expect(fetchMock.mock.calls[1][1]?.body).toBe('{"reportId":12}');
    const headers = fetchMock.mock.calls.map(([, init]) => new Headers(init?.headers));
    expect(headers[0].get('Idempotency-Key')).not.toBe(headers[1].get('Idempotency-Key'));
    expect(headers[0].get('Authorization')).toBe('Bearer access');
    expect(headers[0].has('Content-Type')).toBe(false);
  });
  it('분석 시작의 응답이 유실되면 파일을 중복 업로드하지 않고 같은 키로 재전송한다', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        json({ reportId: 13, filename: '재전송.pdf', parseStatus: 'SUCCEEDED' }, 201),
      )
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(json({ analysisId: 10 }, 202));
    const input = { file: new File(['pdf'], '재전송.pdf'), documentType: '결과 보고서' };
    await expect(serverAnalysisApi.start(input)).rejects.toThrow('network');
    await serverAnalysisApi.start(input);
    expect(fetchMock.mock.calls).toHaveLength(3);
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Idempotency-Key')).toBe(
      new Headers(fetchMock.mock.calls[2][1]?.headers).get('Idempotency-Key'),
    );
  });
  it('롱 폴링에 version을 전달하고 204는 상태 변경 없음으로 반환한다', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(status))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const first = await serverAnalysisApi.progress('9');
    expect(first).toMatchObject({ version: 3, status: 'processing' });
    expect(await serverAnalysisApi.progress('9', first?.version)).toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/analyses/9/status?afterVersion=3');
  });
  it('리포트 재생성이 기존 ID를 반환해도 그대로 사용하고 다음 작업에는 새 키를 쓴다', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => json({ analysisId: 9 }, 202));
    expect(await serverAnalysisApi.retry('9')).toEqual({ analysisId: '9' });
    await serverAnalysisApi.retry('9');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Idempotency-Key')).not.toBe(
      new Headers(fetchMock.mock.calls[1][1]?.headers).get('Idempotency-Key'),
    );
  });
  it('카드 수와 다른 서버 집계 건수를 보존하고 리포트 실패 결과도 표시한다', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        json({
          analysisId: 9,
          reportId: 12,
          status: 'REPORT_GENERATION_FAILED',
          totalScore: 80,
          severityCounts: { HIGH: 2, MEDIUM: 1, LOW: 0, UNDETERMINED: 1 },
          reportGeneration: { status: 'FAILED', resultReportId: null },
        }),
      )
      .mockResolvedValueOnce(
        json({
          analysisId: 9,
          issueGroups: [
            {
              groupId: 5,
              summary: '카드',
              scope: 'DOCUMENT',
              representativeSeverity: 'HIGH',
              severities: ['HIGH'],
              areaCodes: ['STRUCTURE'],
              sourceLocation: null,
              pdfHighlights: [],
            },
          ],
        }),
      );
    const result = await serverAnalysisApi.result('9');
    expect(result.issues).toHaveLength(1);
    expect(result.severityCounts?.high).toBe(2);
    expect(result.reportGenerationFailed).toBe(true);
    expect(result.score).toBe(80);
  });
  it('근거·수정안이 없어도 한 카드의 판정 사유를 모두 보존한다', () => {
    const issue = detailToIssue(serverIssueDetailSchema.parse(detail));
    expect(issue.findings?.map((f) => f.reason)).toEqual(['판정 이유 1', '판정 이유 2']);
    expect(issue.findings?.[1].guidance).toBe('지침 확인');
    expect(issue.suggestionAvailable).toBe(false);
  });
  it('기록 목록은 검색어와 1부터 시작하는 페이지 번호를 서버에 보낸다', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({
        items: [
          {
            resultReportId: 1,
            reportId: 12,
            analysisId: 9,
            filename: '이름 (1).pdf',
            generatedAt: '2026-12-15T01:00:00Z',
          },
        ],
        currentPage: 2,
        totalPages: 3,
      }),
    );
    const result = await serverAnalysisApi.history('이름', 2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('page=2');
    expect(result.items[0]).toMatchObject({
      reportId: '12',
      analysisId: '9',
      filename: '이름 (1).pdf',
    });
    expect(result.totalPages).toBe(3);
  });
});
