import { env } from '../config/env';
import { serverReportSchema } from './contracts';
import { detailToIssue, serverRequest } from './serverAnalysisApi';
import type { AnalysisResult, Severity } from '../types';

export interface ResultReport {
  score: number | null;
  grade: string;
  reviewedAt: string;
  issueCounts: Record<Severity, number>;
  findings: { id: string; title: string; explanation: string; suggestion: string }[];
}

export class ResultReportUnavailableError extends Error {}

export const resultReportApi = {
  async get(analysisId: string, result: AnalysisResult): Promise<ResultReport> {
    if (env.hasApiCapability('analysis')) {
      const response = serverReportSchema.parse(
        await serverRequest(`/analyses/${analysisId}/result-report`),
      );
      if (response.status !== 'SUCCEEDED' || !response.report)
        throw new Error(response.failure?.reason ?? '리포트가 아직 준비되지 않았습니다.');
      const report = response.report;
      const findings = report.issueGroups.map((group) => detailToIssue(group));
      return {
        score: report.totalScore,
        grade: '',
        reviewedAt: report.generatedAt,
        issueCounts: result.severityCounts ?? { high: 0, medium: 0, low: 0, pending: 0 },
        findings: findings.flatMap((group) =>
          (group.findings ?? []).map((f) => ({
            id: f.id,
            title: f.title,
            explanation: f.reason,
            suggestion: group.suggestion,
          })),
        ),
      };
    }
    if (analysisId !== result.id) throw new Error('분석 결과와 리포트가 일치하지 않습니다.');
    return {
      score: result.score,
      grade: result.grade,
      reviewedAt: result.reviewedAt,
      issueCounts: result.issues.reduce<Record<Severity, number>>(
        (counts, issue) => {
          counts[issue.level] += 1;
          return counts;
        },
        { high: 0, medium: 0, low: 0, pending: 0 },
      ),
      findings: result.issues.map((issue) => ({
        id: issue.id,
        title: issue.title,
        explanation: issue.explanation,
        suggestion: issue.level === 'pending' ? '' : issue.suggestion,
      })),
    };
  },
};
