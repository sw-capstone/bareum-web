import { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Link2, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui';
import { useSession } from '../../contexts/session';
import type { User } from '../../types';
import type { VerifiedEmail } from '../../services/authApi';
import { ApiError } from '../../services/httpClient';
import { EmailVerification } from '../auth/EmailVerification';
import { PasswordFields } from '../auth/PasswordFields';
import { isValidPassword } from '../auth/authValidation';

type SettingsPageProps = {
  onBack: () => void;
  // The server callback can replace the temporary local-only name update once available.
  onSaveName?: (name: string) => Promise<User>;
  onSavePassword?: (input: { password: string; verificationToken: string }) => Promise<void>;
  hasPassword?: boolean;
  onPasswordChanged?: () => void;
  onGoToLogin?: () => void;
};

function actionError(cause: unknown, fallback: string) {
  if (cause instanceof ApiError) {
    if (cause.status === 401) return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    return cause.message || fallback;
  }
  return fallback;
}

export function SettingsPage({
  onBack,
  onSaveName,
  onSavePassword,
  hasPassword,
  onPasswordChanged,
  onGoToLogin,
}: SettingsPageProps) {
  const { user, login } = useSession();
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMessage, setNameMessage] = useState('');
  const [nameError, setNameError] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState<VerifiedEmail | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordChanged, setPasswordChanged] = useState(false);
  const passwordEnabled = hasPassword === true && Boolean(onSavePassword);
  const canSavePassword =
    passwordEnabled &&
    Boolean(verifiedEmail) &&
    isValidPassword(password) &&
    password === confirmation &&
    !passwordSaving;

  useEffect(() => {
    if (!passwordChanged || !onGoToLogin) return;
    const timer = window.setTimeout(onGoToLogin, 3000);
    return () => window.clearTimeout(timer);
  }, [passwordChanged, onGoToLogin]);

  const saveName = async () => {
    const trimmed = name.trim();
    if (!user || !trimmed || nameSaving) return;
    setNameSaving(true);
    setNameError('');
    setNameMessage('');
    try {
      const updated = onSaveName ? await onSaveName(trimmed) : { ...user, name: trimmed };
      login(updated);
      setName(updated.name);
      setEditingName(false);
      setNameMessage('이름이 변경되었습니다.');
    } catch (cause) {
      setNameError(actionError(cause, '이름을 변경하지 못했습니다. 다시 시도해 주세요.'));
    } finally {
      setNameSaving(false);
    }
  };

  const savePassword = async () => {
    if (!verifiedEmail || !onSavePassword || !canSavePassword) return;
    setPasswordSaving(true);
    setPasswordError('');
    try {
      await onSavePassword({ password, verificationToken: verifiedEmail.verificationToken });
      setPasswordChanged(true);
      setPassword('');
      setConfirmation('');
      onPasswordChanged?.();
    } catch (cause) {
      setPasswordError(actionError(cause, '비밀번호를 변경하지 못했습니다. 다시 시도해 주세요.'));
    } finally {
      setPasswordSaving(false);
    }
  };

  if (!user) return null;

  return (
    <main className="page settings-page">
      <button className="settings-back" onClick={onBack}>
        <ArrowLeft /> 이전 화면으로
      </button>
      <div className="page-heading settings-page-heading">
        <h1>계정 설정</h1>
      </div>

      <section className="settings-panel">
        <div className="settings-section-heading">
          <span>
            <ShieldCheck />
          </span>
          <div>
            <h2>기본 정보</h2>
          </div>
        </div>
        <div className="settings-field-grid">
          <div>
            <label className="settings-field">
              <span>이름</span>
              <input
                value={editingName ? name : user.name}
                disabled={!editingName || nameSaving}
                maxLength={50}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError('');
                }}
              />
            </label>
            <div className="settings-name-actions">
              {editingName ? (
                <>
                  <Button
                    variant="secondary"
                    disabled={nameSaving}
                    onClick={() => {
                      setName(user.name);
                      setNameError('');
                      setEditingName(false);
                    }}
                  >
                    취소
                  </Button>
                  <Button disabled={!name.trim() || nameSaving} onClick={saveName}>
                    {nameSaving ? '저장 중' : '저장하기'}
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setName(user.name);
                    setNameMessage('');
                    setEditingName(true);
                  }}
                >
                  변경하기
                </Button>
              )}
            </div>
          </div>
          <label className="settings-field">
            <span>이메일</span>
            <input value={user.email} disabled />
          </label>
        </div>
        {nameError && (
          <p className="form-error settings-feedback" role="alert">
            {nameError}
          </p>
        )}
        {nameMessage && (
          <p className="form-success settings-feedback" role="status">
            {nameMessage}
          </p>
        )}
      </section>

      <section className="settings-panel">
        <div className="settings-section-heading">
          <span>
            <Link2 />
          </span>
          <div>
            <h2>간편 로그인</h2>
            <p>Google 계정 연결 기능은 준비 중입니다.</p>
          </div>
        </div>
        <div className="settings-action-row">
          <div className="settings-action-copy">
            <strong>Google 계정</strong>
            <small>현재 계정 연결을 지원하지 않습니다.</small>
          </div>
          <Button variant="secondary" disabled>
            <Link2 /> 계정 연결하기
          </Button>
        </div>
      </section>

      <section className="settings-panel">
        <div className="settings-section-heading">
          <span>
            <KeyRound />
          </span>
          <div>
            <h2>비밀번호 변경</h2>
          </div>
        </div>
        {hasPassword === false ? (
          <p className="settings-pending">
            Google로 가입한 계정은 Google에서 비밀번호를 관리해 주세요.
          </p>
        ) : (
          <>
            <div className="settings-password-flow">
              <EmailVerification
                mode="change-password"
                initialEmail={user.email}
                emailLocked
                disabled={passwordChanged}
                legend="메일 인증"
                showMockHint={false}
                onVerified={(result) => {
                  setVerifiedEmail(result);
                  setPasswordMessage('본인 인증이 완료되었습니다. 새 비밀번호를 입력해 주세요.');
                }}
              />
              <div className={`settings-new-password ${verifiedEmail ? 'is-active' : ''}`}>
                <PasswordFields
                  label="새 비밀번호"
                  password={password}
                  confirmation={confirmation}
                  onPasswordChange={setPassword}
                  onConfirmationChange={setConfirmation}
                  disabled={!verifiedEmail || passwordChanged}
                />
              </div>
            </div>
            {passwordError && (
              <p className="form-error settings-feedback" role="alert">
                {passwordError}
              </p>
            )}
            {passwordMessage && (
              <p className="form-success settings-feedback" role="status">
                {passwordMessage}
              </p>
            )}
            <div className="settings-actions">
              <Button disabled={!canSavePassword} onClick={savePassword}>
                {passwordSaving ? '저장 중' : '저장하기'}
              </Button>
            </div>
          </>
        )}
      </section>

      {passwordChanged && (
        <div
          className="settings-success-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-label="비밀번호 변경 완료"
        >
          <div className="settings-success-card" role="status">
            <h2>비밀번호가 변경되었습니다. 다시 로그인해 주세요.</h2>
            <p>3초 후 로그인 화면으로 이동합니다.</p>
          </div>
        </div>
      )}
    </main>
  );
}
