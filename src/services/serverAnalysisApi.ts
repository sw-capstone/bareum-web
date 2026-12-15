import type { z } from 'zod';
import type { AnalysisResult, Evidence, Issue, Severity } from '../types';
import { request } from './httpClient';
import { getRecentAnalysis, setRecentAnalysis } from '../features/account/recentAnalysis';
import {
  historySchema,
  previewSchema,
  reportUploadSchema,
  serverIssueDetailSchema,
  serverIssueListSchema,
  serverResultSchema,
  serverStartSchema,
  serverStatusSchema,
  type AnalysisProgress,
} from './contracts';

export const levelFor = (value: string): Severity =>
  (({ HIGH: 'high', MEDIUM: 'medium', LOW: 'low', UNDETERMINED: 'pending' }) as const)[
    value as 'HIGH'
  ] ?? 'pending';
export const areaLabels: Record<string, string> = {
  STRUCTURE: '구조',
  REGULATION: '규정',
  EXPRESSION: '표현',
  CONSISTENCY: '정합성',
  SUGGESTION: '수정안',
  SCORING: '점수',
  REPORT_GENERATION: '결과 리포트 생성',
};
const evidenceTypes: Record<string, Evidence['type']> = {
  LAW: '법령',
  LOCAL_LAW: '자치법규',
  ADMINISTRATIVE_RULE: '행정규칙',
  GUIDELINE: '지침',
  HIGHER_LEVEL_PLAN: '상위계획',
  POLICY: '정책',
  OFFICIAL_DOCUMENT: '공문',
  INTERNAL_DIRECTIVE: '방침',
  OTHER: '기타',
};
export const serverRequest = <T>(path: string, init: RequestInit = {}, signal?: AbortSignal) =>
  request<T>(path, init, signal, { auth: 'required' });

// One operation retains its keys across network failures and automatic token renewal.
const uploads = new WeakMap<
  File,
  Map<string, { uploadKey: string; startKey: string; report?: z.infer<typeof reportUploadSchema> }>
>();
const retryKeys = new Map<string, string>();
export const analysisMetadata = new Map<string, { filename: string; reportId: string }>();
function metadataFor(id: string) {
  const recent = getRecentAnalysis();
  return (
    analysisMetadata.get(id) ??
    (recent?.id === id && recent.filename && recent.reportId
      ? { filename: recent.filename, reportId: recent.reportId }
      : undefined)
  );
}
window.addEventListener('bareum:session-expired', () => {
  analysisMetadata.clear();
  retryKeys.clear();
});

export const serverAnalysisApi = {
  async upload(input: { file: File; documentType: string }, signal?: AbortSignal) {
    let operations = uploads.get(input.file);
    if (!operations) {
      operations = new Map();
      uploads.set(input.file, operations);
    }
    let operation = operations.get(input.documentType);
    if (!operation) {
      operation = { uploadKey: crypto.randomUUID(), startKey: crypto.randomUUID() };
      operations.set(input.documentType, operation);
    }
    if (!operation.report) {
      const body = new FormData();
      body.append('file', input.file);
      body.append('reportType', input.documentType === '결과 보고서' ? 'RESULT' : 'PLAN');
      operation.report = reportUploadSchema.parse(
        await serverRequest(
          '/reports',
          { method: 'POST', headers: { 'Idempotency-Key': operation.uploadKey }, body },
          signal,
        ),
      );
    }
    return operation.report;
  },
  async start(input: { file: File; documentType: string }, signal?: AbortSignal) {
    const report = await serverAnalysisApi.upload(input, signal);
    const operation = uploads.get(input.file)?.get(input.documentType);
    if (!operation) throw new Error('업로드 정보를 찾지 못했습니다. 파일을 다시 선택해 주세요.');
    const result = serverStartSchema.parse(
      await serverRequest(
        '/analyses',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': operation.startKey },
          body: JSON.stringify({ reportId: Number(report.reportId) }),
        },
        signal,
      ),
    );
    analysisMetadata.set(result.analysisId, report);
    setRecentAnalysis({
      id: result.analysisId,
      status: 'analyzing',
      filename: report.filename,
      reportId: report.reportId,
    });
    uploads.get(input.file)?.delete(input.documentType);
    return { ...result, filename: report.filename, reportId: report.reportId };
  },
  async progress(
    id: string,
    afterVersion?: number,
    signal?: AbortSignal,
  ): Promise<AnalysisProgress | undefined> {
    const data = await serverRequest(
      `/analyses/${encodeURIComponent(id)}/status${afterVersion === undefined ? '' : `?afterVersion=${afterVersion}`}`,
      { cache: 'no-store' },
      signal,
    );
    if (data === undefined) return undefined;
    const parsed = serverStatusSchema.parse(data);
    const status = (
      {
        PENDING: 'queued',
        PROCESSING: 'processing',
        SUCCEEDED: 'completed',
        PARTIAL_FAILED: 'partial_failed',
        REPORT_GENERATION_FAILED: 'report_failed',
        FAILED: 'failed',
        CANCELLED: 'canceled',
      } as const
    )[parsed.status];
    const checks = parsed.steps.map((s) => ({
      id: s.stepCode === 'REPORT_GENERATION' ? 'report-generation' : s.stepCode,
      label: areaLabels[s.stepCode] ?? s.stepCode,
      status: (
        {
          SUCCEEDED: 'completed',
          PROCESSING: 'processing',
          PENDING: 'pending',
          FAILED: 'failed',
          SKIPPED: 'failed',
          CANCELLED: 'failed',
        } as const
      )[s.status],
      errorCode: s.failureCode ?? undefined,
      errorMessage: s.failureReason ?? undefined,
    }));
    return {
      status,
      version: parsed.version,
      canRetryAnalysis: parsed.canRetryAnalysis,
      progress: parsed.progress,
      step:
        checks.find((c) => c.status === 'processing')?.label ??
        (status === 'completed' ? '분석 완료' : '분석 상태 확인'),
      checks,
      errorCode: parsed.failureCode ?? undefined,
      errorMessage: parsed.failureReason ?? undefined,
      filename: metadataFor(id)?.filename,
    };
  },
  async result(id: string, signal?: AbortSignal): Promise<AnalysisResult> {
    const [aggregateData, listData] = await Promise.all([
      serverRequest(`/analyses/${id}/result`, {}, signal),
      serverRequest(`/analyses/${id}/issue-groups`, {}, signal),
    ]);
    const aggregate = serverResultSchema.parse(aggregateData);
    const list = serverIssueListSchema.parse(listData);
    const meta = metadataFor(id);
    const issues: Issue[] = list.issueGroups.map((card) => ({
      id: card.groupId,
      level: levelFor(card.representativeSeverity),
      status: 'open',
      section: '',
      title: card.summary,
      summary: card.summary,
      original: '',
      suggestion: '',
      explanation: card.summary,
      evidence: [],
      checkArea: card.areaCodes.map((a) => areaLabels[a] ?? a).join(' · '),
      location: card.pdfHighlights.length ? `${card.pdfHighlights[0].page}페이지` : undefined,
      pdfHighlights: card.pdfHighlights,
    }));
    const counts = aggregate.severityCounts;
    return {
      id,
      reportId: aggregate.reportId,
      title: meta?.filename ?? '분석 문서',
      filename: meta?.filename ?? '분석 문서',
      score: aggregate.totalScore,
      grade: '',
      reviewedAt: '',
      sections: [],
      issues,
      live: true,
      severityCounts: counts
        ? {
            high: counts.HIGH,
            medium: counts.MEDIUM,
            low: counts.LOW,
            pending: counts.UNDETERMINED,
          }
        : null,
      reportGenerationFailed: aggregate.reportGeneration.status === 'FAILED',
    };
  },
  async detail(issue: Issue, signal?: AbortSignal): Promise<Issue> {
    const detail = serverIssueDetailSchema.parse(
      await serverRequest(`/issue-groups/${issue.id}`, {}, signal),
    );
    return detailToIssue(detail, issue);
  },
  async retry(id: string, signal?: AbortSignal) {
    const key = retryKeys.get(id) ?? crypto.randomUUID();
    retryKeys.set(id, key);
    const result = serverStartSchema.parse(
      await serverRequest(
        `/analyses/${id}/retry`,
        { method: 'POST', headers: { 'Idempotency-Key': key } },
        signal,
      ),
    );
    const meta = metadataFor(id);
    if (meta) analysisMetadata.set(result.analysisId, meta);
    setRecentAnalysis({ id: result.analysisId, status: 'analyzing', ...meta });
    retryKeys.delete(id);
    return result;
  },
  async preview(reportId: string, signal?: AbortSignal) {
    return previewSchema.parse(
      await serverRequest(`/reports/${reportId}/preview`, { cache: 'no-store' }, signal),
    );
  },
  async history(keyword: string, page: number, signal?: AbortSignal) {
    const parsed = historySchema.parse(
      await serverRequest(
        `/result-reports?${new URLSearchParams({ keyword, page: String(page) })}`,
        {},
        signal,
      ),
    );
    parsed.items.forEach((item) =>
      analysisMetadata.set(item.analysisId, { filename: item.filename, reportId: item.reportId }),
    );
    return parsed;
  },
};

export function detailToIssue(
  detail: z.infer<typeof serverIssueDetailSchema>,
  card?: Issue,
): Issue {
  const findings = detail.issues.map((f) => ({
    id: f.issueId,
    title: f.title,
    reason: f.reason,
    guidance: f.reviewGuidance ?? undefined,
    level: levelFor(f.severity),
    evidence: f.evidences.map((e) => ({
      source: [e.sourceTitle, e.sourceLocator].filter(Boolean).join(' · '),
      quote: e.quotedText ?? '',
      type: evidenceTypes[e.evidenceType] ?? '기타',
      url: e.sourceUrl ?? undefined,
    })),
  }));
  return {
    id: detail.groupId,
    level: card?.level ?? findings[0]?.level ?? 'pending',
    status: 'open',
    section: '',
    title: card?.title ?? findings.map((f) => f.title).join(' · '),
    summary: card?.summary ?? '',
    original: detail.originalText ?? '',
    explanation: findings.map((f) => f.reason).join('\n'),
    suggestion: detail.suggestion?.changes.map((c) => c.replacement).join('\n') ?? '',
    suggestionAvailable: !!detail.suggestion,
    evidence: findings.flatMap((f) => f.evidence),
    findings,
    pdfHighlights: detail.pdfHighlights,
    location: card?.location,
    checkArea: card?.checkArea,
  };
}
