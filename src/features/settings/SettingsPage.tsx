import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, KeyRound, Link2, ShieldCheck, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { useSession } from '../../contexts/session';
import type { User } from '../../types';
import type { VerifiedEmail } from '../../services/authApi';
import { ApiError } from '../../services/httpClient';
import { EmailVerification } from '../auth/EmailVerification';
import { PasswordFields } from '../auth/PasswordFields';
import { env } from '../../config/env';
import type { WithdrawalProof, withdrawalApi } from '../../services/withdrawalApi';
import { GoogleLoginButton } from '../auth/GoogleLoginButton';
import { useVerificationTimer } from '../auth/useVerificationTimer';
import { formatRemainingTime, isValidPassword } from '../auth/authValidation';

type SettingsPageProps = {
  onBack: () => void;
  onSaveName?: (name: string) => Promise<User>;
  onSavePassword?: (input: { password: string; verificationToken: string }) => Promise<void>;
  hasPassword?: boolean;
  onPasswordChanged?: () => void;
  withdrawal?: typeof withdrawalApi;
  onWithdrawalCompleted?: () => void;
};

function actionError(cause: unknown, fallback: string) {
  if (cause instanceof ApiError) {
    if (cause.status === 401) return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    if (cause.code === 'AUTH-0031') return '현재 비밀번호와 다른 비밀번호를 입력해 주세요.';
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
  withdrawal,
  onWithdrawalCompleted,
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
  const [verificationKey, setVerificationKey] = useState(0);
  const passwordEnabled = hasPassword === true && Boolean(onSavePassword);
  const canSavePassword =
    passwordEnabled &&
    Boolean(verifiedEmail) &&
    isValidPassword(password) &&
    password === confirmation &&
    !passwordSaving;

  const saveName = async () => {
    const trimmed = name.trim();
    if (!user || !onSaveName || !trimmed || trimmed.length > 255 || nameSaving) return;
    setNameSaving(true);
    setNameError('');
    setNameMessage('');
    try {
      const updated = await onSaveName(trimmed);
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
      if (cause instanceof ApiError && (cause.code === 'AUTH-0007' || cause.code === 'AUTH-0013')) {
        setVerifiedEmail(null);
        setPassword('');
        setConfirmation('');
        setVerificationKey((key) => key + 1);
        setPasswordMessage('');
        setPasswordError('이메일 인증이 만료되었거나 유효하지 않습니다. 다시 인증해 주세요.');
        return;
      }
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
                maxLength={255}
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
                  <Button
                    disabled={!name.trim() || name.trim().length > 255 || nameSaving || !onSaveName}
                    onClick={saveName}
                  >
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
                key={verificationKey}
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
                onReset={() => {
                  setVerifiedEmail(null);
                  setPasswordMessage('');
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

      <WithdrawalSection
        key={user.email}
        email={user.email}
        hasPassword={hasPassword !== false}
        actions={withdrawal}
        onCompleted={onWithdrawalCompleted}
      />
    </main>
  );
}

function WithdrawalSection({
  email,
  hasPassword,
  actions,
  onCompleted,
}: {
  email: string;
  hasPassword: boolean;
  actions?: SettingsPageProps['withdrawal'];
  onCompleted?: () => void;
}) {
  const [code, setCode] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [proof, setProof] = useState<WithdrawalProof | null>(null);
  const [nonce, setNonce] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const timer = useVerificationTimer();
  const controller = useRef<AbortController | null>(null);
  const verified = proof !== null && timer.remainingSeconds > 0;
  useEffect(() => () => controller.current?.abort(), []);
  const startTimer = (seconds: number) => {
    setExpiresAt(Date.now() + seconds * 1000);
    timer.start(seconds);
  };
  const resetProof = () => {
    setProof(null);
    setNonce('');
    setCode('');
    setEmailSent(false);
    timer.stop();
  };
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setError('');
    try {
      await action(request.signal);
    } catch (cause) {
      if (request.signal.aborted) return;
      if (
        cause instanceof ApiError &&
        ['MEMBER-0003', 'AUTH-0007', 'AUTH-0013', 'AUTH-0008'].includes(cause.code ?? '')
      ) {
        resetProof();
        setConfirming(false);
      }
      setError(withdrawalError(cause));
    } finally {
      controller.current = null;
      if (!request.signal.aborted) setPending(false);
    }
  };

  return (
    <section className="settings-panel settings-withdrawal">
      <div className="settings-section-heading">
        <span>
          <Trash2 />
        </span>
        <div>
          <h2>회원 탈퇴</h2>
        </div>
      </div>
      <p className="settings-withdrawal-intro">탈퇴 전 본인 확인이 필요합니다.</p>
      {hasPassword ? (
        <div className="settings-withdrawal-verification">
          <label className="settings-field">
            <span>가입 이메일</span>
            <input value={email} disabled />
          </label>
          <Button
            type="button"
            variant="secondary"
            disabled={!actions || pending || verified}
            onClick={() => {
              if (!actions) return;
              void run(async (signal) => {
                setProof(null);
                setCode('');
                timer.stop();
                const delivery = await actions.sendEmail(emailSent, signal);
                setEmailSent(true);
                startTimer(delivery.expiresIn);
              });
            }}
          >
            {emailSent ? '재발송' : '메일 전송'}
          </Button>
          <label className="settings-field settings-withdrawal-code">
            <span>인증번호</span>
            <span className="verification-code-input">
              <input
                inputMode="numeric"
                maxLength={6}
                placeholder="인증번호 입력"
                value={code}
                disabled={!emailSent || !timer.remainingSeconds || verified || pending}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              />
              {emailSent && !proof && (
                <span className="verification-timer" aria-label="인증 제한 시간">
                  {formatRemainingTime(timer.remainingSeconds)}
                </span>
              )}
            </span>
          </label>
          <Button
            type="button"
            variant="secondary"
            disabled={
              !actions ||
              !emailSent ||
              !timer.remainingSeconds ||
              code.length !== 6 ||
              verified ||
              pending
            }
            onClick={() => {
              if (!actions) return;
              void run(async (signal) => {
                const result = await actions.verifyEmail(code, signal);
                setProof({ verificationToken: result.verificationToken });
                setCode('');
                startTimer(result.expiresIn);
              });
            }}
          >
            인증확인
          </Button>
        </div>
      ) : (
        <div>
          <Button
            type="button"
            variant="secondary"
            disabled={!actions || pending || verified || !env.googleIdentityConfigured}
            onClick={() => {
              if (!actions) return;
              resetProof();
              void run(async (signal) => {
                const result = await actions.verifyGoogle(signal);
                setNonce(result.nonce);
                startTimer(result.expiresIn);
              });
            }}
          >
            {nonce ? 'Google 재인증 다시 시작' : 'Google 계정 재인증'}
          </Button>
          {nonce && timer.remainingSeconds > 0 && !verified && (
            <GoogleLoginButton
              nonce={nonce}
              onCredential={(idToken) => {
                if (Date.now() < expiresAt) setProof({ idToken });
              }}
            />
          )}
        </div>
      )}
      {(nonce || (emailSent && timer.remainingSeconds === 0)) && !verified && (
        <p className="settings-feedback" role="status">
          {timer.remainingSeconds > 0
            ? `인증 남은 시간 ${formatRemainingTime(timer.remainingSeconds)}`
            : '인증 시간이 만료되었습니다. 다시 인증해 주세요.'}
        </p>
      )}
      {proof && !verified && !emailSent && !nonce && (
        <p className="settings-feedback">인증 시간이 만료되었습니다. 다시 인증해 주세요.</p>
      )}
      {verified && (
        <p className="form-success settings-feedback" role="status">
          본인 확인이 완료되었습니다.
        </p>
      )}
      {error && !confirming && (
        <p className="form-error settings-feedback" role="alert">
          {error}
        </p>
      )}
      {!actions && (
        <p className="settings-pending">회원 탈퇴 인증 기능은 서버 준비 후 사용할 수 있습니다.</p>
      )}
      <div className="settings-actions">
        <Button
          type="button"
          variant="danger"
          disabled={!verified || pending}
          onClick={() => setConfirming(true)}
        >
          탈퇴하기
        </Button>
      </div>
      {confirming && (
        <Modal label="회원 탈퇴 확인" onClose={() => !pending && setConfirming(false)}>
          <div className="modal-head">
            <span className="warning-mark">
              <Trash2 />
            </span>
            <div>
              <h2>정말 탈퇴하시겠습니까?</h2>
              <p>
                계정 정보와 저장된 보고서·분석 기록이 삭제 처리되며 복구할 수 없습니다. 재가입해도
                이전 기록은 복원되지 않습니다.
              </p>
            </div>
          </div>
          {(error || (!verified && !pending)) && (
            <p className="form-error settings-withdrawal-modal-error" role="alert">
              {error || '인증 시간이 만료되었습니다. 취소한 뒤 다시 인증해 주세요.'}
            </p>
          )}
          <div className="modal-actions">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              취소
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={pending || !verified}
              onClick={() => {
                if (!actions || !proof || Date.now() >= expiresAt) return;
                void run(async (signal) => {
                  const result = await actions.withdraw(proof, signal);
                  setConfirming(false);
                  if (result === 'blocked') {
                    setBlocked(true);
                    return;
                  }
                  resetProof();
                  onCompleted?.();
                });
              }}
            >
              {pending ? '처리 중' : '탈퇴하기'}
            </Button>
          </div>
        </Modal>
      )}
      {blocked && (
        <Modal label="회원 탈퇴 제한" onClose={() => setBlocked(false)}>
          <div className="modal-head">
            <span className="warning-mark">!</span>
            <div>
              <h2>진행 중인 작업이 있어서 탈퇴가 제한됩니다</h2>
            </div>
          </div>
          <div className="modal-actions">
            <Button type="button" onClick={() => setBlocked(false)}>
              확인
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function withdrawalError(cause: unknown) {
  if (!(cause instanceof ApiError)) {
    return cause instanceof Error && cause.message.startsWith('인증 메일')
      ? cause.message
      : '요청을 처리하지 못했습니다. 다시 시도해 주세요.';
  }
  const messages: Record<string, string> = {
    'AUTH-0007': '유효하지 않은 이메일 인증입니다. 다시 인증해 주세요.',
    'AUTH-0008': '인증번호가 만료되었습니다. 다시 발송해 주세요.',
    'AUTH-0009': '인증번호가 일치하지 않습니다.',
    'AUTH-0011': '이미 인증된 요청입니다. 새 인증번호를 받아 주세요.',
    'AUTH-0013': '이메일 인증이 만료되었습니다. 다시 인증해 주세요.',
    'AUTH-0015': 'Google 계정으로 다시 인증해 주세요.',
    'AUTH-0018': '회원 탈퇴 요청에 접근할 권한이 없습니다.',
    'AUTH-0025': 'Google 인증을 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    'AUTH-0026': 'Google 인증을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    'MEMBER-0003':
      '계정 유형을 확인하고, Google 전용 계정은 연결된 Google 계정으로 다시 인증해 주세요.',
  };
  if (cause.status === 429) return '인증 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
  return (
    messages[cause.code ?? ''] ??
    (cause.status >= 500
      ? '잠시 후 다시 시도해 주세요.'
      : actionError(cause, '요청을 처리하지 못했습니다.'))
  );
}
