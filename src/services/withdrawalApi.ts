import {
  verificationDeliverySchema,
  verifyEmailResponseSchema,
  withdrawalNonceSchema,
} from './contracts';
import { ApiError, request } from './httpClient';

const base = '/members/me/withdrawal';
const required = { auth: 'required' } as const;

export type WithdrawalProof = { verificationToken: string } | { idToken: string };

export const withdrawalApi = {
  async sendEmail(resend: boolean, signal?: AbortSignal) {
    const path = `${base}/email-verification${resend ? '/resend' : ''}`;
    let delivery = verificationDeliverySchema.parse(
      await request(path, { method: 'POST' }, signal, required),
    );
    const { requestId } = delivery;
    for (let attempt = 0; delivery.status === 'PENDING' && attempt < 60; attempt++) {
      await new Promise((resolve) => window.setTimeout(resolve, 500));
      signal?.throwIfAborted();
      try {
        delivery = verificationDeliverySchema.parse(
          await request(
            `/auth/email-verification/deliveries/${encodeURIComponent(requestId)}`,
            { cache: 'no-store' },
            signal,
            { auth: 'none' },
          ),
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) break;
        throw error;
      }
    }
    if (delivery.status !== 'SENT') {
      throw new Error('인증 메일 발송을 확인하지 못했습니다. 다시 시도해 주세요.');
    }
    return delivery;
  },
  async verifyEmail(code: string, signal?: AbortSignal) {
    return verifyEmailResponseSchema.parse(
      await request(
        `${base}/email-verification/code`,
        { method: 'POST', body: JSON.stringify({ code }) },
        signal,
        required,
      ),
    );
  },
  async verifyGoogle(signal?: AbortSignal) {
    return withdrawalNonceSchema.parse(
      await request(`${base}/google-nonce`, { method: 'POST' }, signal, required),
    );
  },
  async withdraw(proof: WithdrawalProof, signal?: AbortSignal): Promise<'completed' | 'blocked'> {
    try {
      const result = await request(
        '/members/me',
        {
          method: 'DELETE',
          credentials: 'include',
          body: JSON.stringify(proof),
        },
        signal,
        required,
      );
      if (result !== undefined) throw new Error('탈퇴 완료 응답을 확인하지 못했습니다.');
      return 'completed';
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'MEMBER-0002') {
        return 'blocked';
      }
      throw error;
    }
  },
};
