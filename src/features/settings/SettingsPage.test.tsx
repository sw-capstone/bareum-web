import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../contexts/session';
import { Header } from '../../components/Header';
import type { User } from '../../types';
import { SettingsPage } from './SettingsPage';

const initialUser = { name: '박바름', email: 'name@gov.kr' };

function TestPage({
  onSaveName,
  hasPassword,
}: {
  onSaveName?: (name: string) => Promise<User>;
  hasPassword?: boolean;
}) {
  const [user, setUser] = useState<User>(initialUser);
  return (
    <SessionContext.Provider value={{ user, isLoading: false, login: setUser, logout: vi.fn() }}>
      <Header user={user} screen="settings" onNavigate={vi.fn()} onLogout={vi.fn()} />
      <SettingsPage onBack={vi.fn()} onSaveName={onSaveName} hasPassword={hasPassword} />
    </SessionContext.Provider>
  );
}

describe('SettingsPage', () => {
  it('이름을 입력해 저장하면 기본 정보와 상단 메뉴 이름을 함께 바꾼다', async () => {
    const interaction = userEvent.setup();
    render(<TestPage onSaveName={async (name) => ({ ...initialUser, name })} />);

    expect(screen.getByDisplayValue('박바름')).toBeDisabled();
    expect(screen.getByDisplayValue('name@gov.kr')).toBeDisabled();
    expect(screen.getByText('이메일')).toBeInTheDocument();
    await interaction.click(screen.getByRole('button', { name: '변경하기' }));
    await interaction.clear(screen.getByDisplayValue('박바름'));
    expect(screen.getAllByRole('button', { name: '저장하기' })[0]).toBeDisabled();
    await interaction.type(screen.getByRole('textbox', { name: '이름' }), '새 이름');
    const saveButton = screen.getAllByRole('button', { name: '저장하기' })[0];
    expect(saveButton).toBeEnabled();
    await interaction.click(saveButton);
    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('새 이름');
    expect(screen.getByRole('button', { name: /새 이름/ })).toBeInTheDocument();
    await interaction.click(screen.getByRole('button', { name: /새 이름/ }));
    expect(within(screen.getByRole('menu')).getByText('새 이름')).toBeInTheDocument();
    expect(screen.getByText('이름이 변경되었습니다.')).toBeInTheDocument();
  });

  it('서버 저장 성공 후에만 사용자 이름을 갱신한다', async () => {
    const interaction = userEvent.setup();
    const onSaveName = vi.fn(async (name: string) => ({ ...initialUser, name }));
    render(<TestPage onSaveName={onSaveName} />);

    await interaction.click(screen.getByRole('button', { name: '변경하기' }));
    await interaction.clear(screen.getByRole('textbox', { name: '이름' }));
    await interaction.type(screen.getByRole('textbox', { name: '이름' }), '새 이름');
    await interaction.click(screen.getAllByRole('button', { name: '저장하기' })[0]);
    await waitFor(() => expect(screen.getByText('이름이 변경되었습니다.')).toBeInTheDocument());
    expect(onSaveName).toHaveBeenCalledWith('새 이름');
    expect(screen.getByRole('button', { name: /새 이름/ })).toBeInTheDocument();
  });

  it('메일 전송 진입은 열어 두고 Google 전용 계정은 비밀번호 변경을 숨긴다', () => {
    const { rerender } = render(<TestPage />);
    expect(screen.getByRole('button', { name: '메일 전송' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: '이메일 아이디' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: '이메일 도메인' })).toBeDisabled();
    expect(screen.getByLabelText('새 비밀번호')).toBeDisabled();
    expect(screen.queryByDisplayValue('password0000')).not.toBeInTheDocument();
    expect(screen.queryByText(/서버 기능이 준비되면/)).not.toBeInTheDocument();
    expect(screen.queryByText('가입 이메일 본인 인증')).not.toBeInTheDocument();

    rerender(<TestPage hasPassword={false} />);
    expect(
      screen.getByText('Google로 가입한 계정은 Google에서 비밀번호를 관리해 주세요.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '메일 전송' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /계정 연결하기/ })).toBeDisabled();
  });
});
