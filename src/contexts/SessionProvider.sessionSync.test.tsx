import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from './SessionProvider';
import { useSession } from './session';
import { SESSION_END_KEY } from './sessionSync';

vi.mock('../config/env', () => ({
  env: { localPreviewAuth: false, hasApiCapability: () => false },
}));

describe('동일 계정의 다른 탭 로그인 종료', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('다른 계정의 종료 알림은 무시하고 동일 계정의 종료 알림은 반영한다', () => {
    const { result } = renderHook(() => useSession(), { wrapper: SessionProvider });
    act(() => result.current.login({ name: '박바름', email: 'name@gov.kr' }));

    act(() =>
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: SESSION_END_KEY,
          newValue: JSON.stringify({ email: 'another@gov.kr', id: 'one' }),
        }),
      ),
    );
    expect(result.current.user?.email).toBe('name@gov.kr');

    act(() =>
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: SESSION_END_KEY,
          newValue: JSON.stringify({ email: 'name@gov.kr', id: 'two' }),
        }),
      ),
    );
    expect(result.current.user).toBeNull();
    expect(sessionStorage.getItem('bareum:user')).toBeNull();
  });
});
