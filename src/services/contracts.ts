import { z } from 'zod';

const documentNameSchema = z.string().transform((name) => name.normalize('NFC'));

export const severitySchema = z.enum(['high', 'medium', 'low', 'pending']);
export const issueStatusSchema = z.enum(['open', 'resolved', 'ignored']);
export const userSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  hasPassword: z.boolean().optional(),
});
export const currentUserSchema = userSchema.extend({
  memberId: z.number().int().positive(),
  hasPassword: z.boolean(),
});
export const loginTokenSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
  sessionExpiresIn: z.number().int().positive(),
});
export const csrfTokenSchema = z.object({
  headerName: z.literal('X-CSRF-TOKEN'),
  token: z.string().min(1),
});
export const emailSignupResponseSchema = z.object({ memberId: z.number().int().positive() });
export const googleLoginResponseSchema = z.discriminatedUnion('status', [
  loginTokenSchema.extend({ status: z.literal('LOGIN') }),
  z.object({
    status: z.literal('SIGNUP_REQUIRED'),
    signupToken: z.string().min(1),
    signupExpiresIn: z.number().int().positive(),
  }),
]);
export const verificationDeliverySchema = z.object({
  requestId: z.string().uuid(),
  status: z.enum(['PENDING', 'SENT', 'FAILED', 'CANCELLED']),
  expiresIn: z.number().int().nonnegative(),
});
export const verifyEmailResponseSchema = z.object({
  verificationToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
});
export const emailAvailabilitySchema = z.object({ available: z.boolean() });
const evidenceSchema = z.object({
  source: z.string(),
  quote: z.string(),
  type: z
    .enum(['법령', '자치법규', '행정규칙', '지침', '상위계획', '정책', '공문', '방침', '기타'])
    .optional(),
  url: z.string().url().optional(),
});
const segmentSchema = z.object({
  text: z.string(),
  issueId: z.string().optional(),
  level: severitySchema.optional(),
});
const issueSchema = z.object({
  id: z.string(),
  level: severitySchema,
  status: issueStatusSchema,
  sectionId: z.string().optional(),
  section: z.string(),
  location: z.string().optional(),
  locationOrder: z.number().optional(),
  checkArea: z.string().optional(),
  title: z.string(),
  summary: z.string(),
  original: z.string(),
  suggestion: z.string(),
  appliedText: z.string().nullable().optional(),
  suggestionAvailable: z.boolean().optional(),
  canRegenerate: z.boolean().optional(),
  explanation: z.string(),
  pendingReason: z.string().optional(),
  userChecks: z.array(z.string()).optional(),
  evidence: z.array(evidenceSchema),
});

export const analysisResultSchema = z.object({
  id: z.string(),
  title: documentNameSchema,
  filename: documentNameSchema,
  reviewedAt: z.string(),
  score: z.number().min(0).max(100),
  grade: z.string(),
  sections: z.array(
    z.object({
      id: z.string(),
      number: z.number(),
      title: z.string(),
      paragraphs: z.array(z.array(segmentSchema)),
    }),
  ),
  issues: z.array(issueSchema),
});

export const startAnalysisResponseSchema = z.object({ analysisId: z.string() });
export const analysisCheckSchema = z.object({
  id: z.string(),
  label: z.string(),
  status: z.enum(['pending', 'processing', 'completed', 'failed']),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
  failedAt: z.string().optional(),
});
export const analysisProgressSchema = z.object({
  version: z.number().optional(),
  canRetryAnalysis: z.boolean().optional(),
  status: z.enum([
    'queued',
    'processing',
    'paused',
    'completed',
    'partial_failed',
    'failed',
    'canceled',
    'report_failed',
  ]),
  progress: z.number().min(0).max(100),
  step: z.string(),
  title: documentNameSchema.optional(),
  filename: documentNameSchema.optional(),
  documentType: z.string().optional(),
  checks: z.array(analysisCheckSchema).optional(),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
});

export type AnalysisCheck = z.infer<typeof analysisCheckSchema>;
export type AnalysisProgress = z.infer<typeof analysisProgressSchema>;

// Public server contracts; UI models above also support local previews.
const serverId = z.number().int().positive().transform(String);
const stepStatus = z.enum(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'SKIPPED']);
const serverStatus = z.enum([
  'PENDING',
  'PROCESSING',
  'SUCCEEDED',
  'PARTIAL_FAILED',
  'REPORT_GENERATION_FAILED',
  'FAILED',
  'CANCELLED',
]);
const serverSeverity = z.enum(['HIGH', 'MEDIUM', 'LOW', 'UNDETERMINED']);
export const reportUploadSchema = z.object({
  reportId: serverId,
  filename: documentNameSchema,
  parseStatus: z.literal('SUCCEEDED'),
});
export const serverStartSchema = z.object({ analysisId: serverId });
export const serverStatusSchema = z.object({
  analysisId: serverId,
  status: serverStatus,
  version: z.number().int().nonnegative(),
  progress: z.number().min(0).max(100),
  failureCode: z.string().nullable(),
  failureReason: z.string().nullable(),
  canRetryAnalysis: z.boolean(),
  steps: z.array(
    z.object({
      stepCode: z.string(),
      status: stepStatus,
      failureCode: z.string().nullable(),
      failureReason: z.string().nullable(),
    }),
  ),
});
export const serverResultSchema = z.object({
  analysisId: serverId,
  reportId: serverId,
  status: serverStatus,
  totalScore: z.number().nullable(),
  severityCounts: z
    .object({ HIGH: z.number(), MEDIUM: z.number(), LOW: z.number(), UNDETERMINED: z.number() })
    .nullable(),
  reportGeneration: z.object({ status: stepStatus, resultReportId: serverId.nullable() }),
});
const pdfHighlightSchema = z.object({
  page: z.number().int().positive(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  precision: z.enum(['block', 'cell']),
  coordinateSystem: z.literal('UNROTATED_PDF_POINTS'),
});
const sourceLocationSchema = z
  .object({
    targetId: z.string(),
    blockId: z.string(),
    cellId: z.string().nullable(),
    start: z.number().nullable(),
    end: z.number().nullable(),
  })
  .nullable();
export const serverIssueListSchema = z.object({
  analysisId: serverId,
  issueGroups: z.array(
    z.object({
      groupId: serverId,
      summary: z.string(),
      scope: z.enum(['SENTENCE', 'PARAGRAPH', 'SECTION', 'DOCUMENT']),
      representativeSeverity: serverSeverity,
      severities: z.array(serverSeverity),
      areaCodes: z.array(z.string()),
      sourceLocation: sourceLocationSchema,
      pdfHighlights: z.array(pdfHighlightSchema),
    }),
  ),
});
export const serverIssueDetailSchema = z.object({
  groupId: serverId,
  analysisId: serverId,
  scope: z.string(),
  originalText: z.string().nullable(),
  sourceLocation: sourceLocationSchema,
  pdfHighlights: z.array(pdfHighlightSchema),
  issues: z.array(
    z.object({
      issueId: serverId,
      areaCode: z.string(),
      severity: serverSeverity,
      title: z.string(),
      reason: z.string(),
      reviewGuidance: z.string().nullable(),
      evidences: z.array(
        z.object({
          evidenceType: z.string(),
          sourceTitle: z.string(),
          sourceLocator: z.string().nullable(),
          quotedText: z.string().nullable(),
          sourceUrl: z.string().nullable(),
        }),
      ),
    }),
  ),
  suggestion: z
    .object({
      generationType: z.enum(['RULE', 'LLM']),
      changes: z.array(z.object({ replacement: z.string() })),
    })
    .nullable(),
});
export const previewSchema = z.object({
  reportId: serverId,
  pdfUrl: z.string().url(),
  expiresAt: z.string().datetime(),
});
export const historySchema = z.object({
  items: z.array(
    z.object({
      resultReportId: serverId,
      reportId: serverId,
      analysisId: serverId,
      filename: documentNameSchema,
      generatedAt: z.string().datetime(),
    }),
  ),
  currentPage: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
});
export const serverReportSchema = z.object({
  analysisId: serverId,
  status: stepStatus,
  failure: z.object({ code: z.string().nullable(), reason: z.string().nullable() }).nullable(),
  report: z
    .object({
      resultReportId: serverId,
      summary: z.string(),
      totalScore: z.number().nullable(),
      analyzedAt: z.string().datetime().nullable(),
      generatedAt: z.string().datetime(),
      issueGroups: z.array(serverIssueDetailSchema),
    })
    .nullable(),
});

export const withdrawalNonceSchema = z.object({
  nonce: z.string().min(1),
  expiresIn: z.number().int().positive(),
});
