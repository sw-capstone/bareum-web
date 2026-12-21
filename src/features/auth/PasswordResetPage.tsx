import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { AuthShell } from './AuthShell';
import { EmailVerification } from './EmailVerification';
import { PasswordFields } from './PasswordFields';
import { isValidPassword } from './authValidation';
import { authApi, type VerifiedEmail } from '../../services/authApi';
import { ApiError } from '../../services/httpClient';
import { clearAccessToken } from '../../services/httpClient';
import { useSession } from '../../contexts/session';
import { useQueryClient } from '@tanstack/react-query';
import { clearAnalysisSession } from '../account/recentAnalysis';
import { notifyOtherTabsOfSessionEnd } from '../../contexts/sessionSync';

export function PasswordResetPage() {
  const navigate = useNavigate();
  const { logout } = useSession();
  const queryClient = useQueryClient();
  const [verifiedEmail, setVerifiedEmail] = useState<VerifiedEmail | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [verificationKey, setVerificationKey] = useState(0);
  const canSubmit =
    Boolean(verifiedEmail) && isValidPassword(password) && password === confirmation;

  if (completed)
    return (
      <AuthShell>
        <div className="auth-card auth-card--reset" role="status">
          <div className="auth-card__heading">
            <h1>비밀번호가 변경되었습니다</h1>
          </div>
          <Button type="button" size="lg" onClick={() => navigate('/login', { replace: true })}>
            로그인 화면으로
          </Button>
        </div>
      </AuthShell>
    );

  return (
    <AuthShell>
      <form
        className="auth-card auth-card--reset"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSubmit || !verifiedEmail) return;
          setError('');
          setIsSubmitting(true);
          try {
            await authApi.resetPassword({
              email: verifiedEmail.email,
              password,
              verificationToken: verifiedEmail.verificationToken,
            });
            notifyOtherTabsOfSessionEnd(verifiedEmail.email);
            clearAccessToken();
            queryClient.clear();
            clearAnalysisSession();
            logout();
            setVerifiedEmail(null);
            setPassword('');
            setConfirmation('');
            setCompleted(true);
          } catch (cause) {
            if (
              cause instanceof ApiError &&
              (cause.code === 'AUTH-0007' || cause.code === 'AUTH-0013')
            ) {
              setVerifiedEmail(null);
              setPassword('');
              setConfirmation('');
              setVerificationKey((key) => key + 1);
              setError('이메일 인증이 만료되었거나 유효하지 않습니다. 다시 인증해 주세요.');
              return;
            }
            setError(
              cause instanceof ApiError
                ? cause.code === 'AUTH-0031'
                  ? '현재 비밀번호와 다른 비밀번호를 입력해 주세요.'
                  : cause.message
                : '비밀번호를 변경하지 못했습니다. 다시 시도해 주세요.',
            );
          } finally {
            setIsSubmitting(false);
          }
        }}
      >
        <button type="button" className="auth-back" onClick={() => navigate('/login')}>
          <ArrowLeft /> 로그인으로
        </button>
        <div className="auth-card__heading">
          <h1>비밀번호 찾기</h1>
          <p>가입한 이메일을 인증한 뒤 새 비밀번호를 설정해 주세요.</p>
        </div>
        <EmailVerification
          key={verificationKey}
          mode="reset"
          onVerified={setVerifiedEmail}
          onReset={() => setVerifiedEmail(null)}
        />
        <PasswordFields
          label="새 비밀번호"
          password={password}
          confirmation={confirmation}
          onPasswordChange={setPassword}
          onConfirmationChange={setConfirmation}
          disabled={!verifiedEmail}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!canSubmit || isSubmitting}>
          {isSubmitting ? '변경 중' : '완료'}
        </Button>
      </form>
    </AuthShell>
  );
}
