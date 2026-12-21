import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config/env', () => ({
  env: {
    apiBaseUrl: 'https://web.example/api/v1',
    authApiBaseUrl: 'https://web.example/api/v1',
    useMockApi: false,
    hasApiCapability: () => true,
  },
}));

import { authApi } from './authApi';
import { clearAccessToken, setAccessToken } from './httpClient';

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const noContent = () => new Response(null, { status: 204 });

describe('계정 관리 API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearAccessToken();
  });

  it('이름 PATCH가 성공한 뒤 현재 회원을 다시 조회한다', async () => {
    setAccessToken('access');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(noContent())
      .mockResolvedValueOnce(
        response({ memberId: 1, name: '새 이름', email: 'user@example.com', hasPassword: true }),
      );

    await expect(authApi.updateName(' 새 이름 ')).resolves.toEqual({
      name: '새 이름',
      email: 'user@example.com',
      hasPassword: true,
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://web.example/api/v1/members/me/name',
      'https://web.example/api/v1/auth/me',
    ]);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'PATCH',
      body: '{"name":"새 이름"}',
    });
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer access',
    );
  });

  it('비밀번호 찾기는 비로그인 PATCH로 저장하고 쿠키 삭제를 반영한다', async () => {
    setAccessToken('access');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(noContent());
    await authApi.resetPassword({
      email: 'user@example.com',
      verificationToken: 'proof',
      password: 'Password123!',
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://web.example/api/v1/auth/password/reset');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'PATCH', credentials: 'include' });
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
  });

  it('로그인 후 비밀번호 변경은 Bearer와 쿠키를 함께 보내며 본문에 비밀번호 확인을 포함하지 않는다', async () => {
    setAccessToken('access');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(noContent());
    await authApi.changePassword({ verificationToken: 'proof', password: 'Password123!' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://web.example/api/v1/auth/password');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'PATCH',
      credentials: 'include',
      body: '{"verificationToken":"proof","password":"Password123!"}',
    });
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer access',
    );
  });

  it('로그인 후 인증번호 확인은 이메일과 목적을 보내지 않는다', async () => {
    setAccessToken('access');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(response({ verificationToken: 'proof', expiresIn: 600 }));
    await authApi.verifyEmail('user@example.com', '123456', 'password-change');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://web.example/api/v1/auth/password/email-verification/code',
    );
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"code":"123456"}');
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(
      'Bearer access',
    );
  });
});
