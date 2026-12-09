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
  status: z.enum([
    'queued',
    'processing',
    'paused',
    'completed',
    'partial_failed',
    'failed',
    'canceled',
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
