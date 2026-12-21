import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { Header } from '../components/Header';
import { Button } from '../components/ui';
import { env } from '../config/env';
import { PageError, PageLoading } from '../components/AsyncState';
import { useSession } from '../contexts/session';
import {
  analysisKeys,
  useAnalysisProgress,
  useAnalysisResult,
  useCancelAnalysis,
  useRetryAnalysis,
  useStartAnalysis,
} from '../hooks/useAnalysis';
import type { Screen } from '../types';
import { LoginPage } from '../features/auth/LoginPage';
import { PasswordResetPage } from '../features/auth/PasswordResetPage';
import { SignupPage } from '../features/auth/SignupPage';
import { TermsPage } from '../features/auth/TermsPage';
import { useSignupFlow } from '../features/auth/signupFlow';
import { UploadPage } from '../features/upload/UploadPage';
import { AnalysisPage, FailedPage } from '../features/analysis/AnalysisPage';
import { ResultPage } from '../features/result/ResultPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { AnalysisHistoryPage, LoginManagementPage } from '../features/account/AccountPages';
import {
  getRecentAnalysis,
  getAnalysisRecords,
  completeAnalysis,
  deleteAnalysisRecord,
  ensureAnalysisHistoryDemo,
  RECENT_ANALYSIS_EVENT,
  setRecentAnalysis,
  type RecentAnalysis,
} from '../features/account/recentAnalysis';
import { withdrawalApi } from '../services/withdrawalApi';
import { authApi } from '../services/authApi';
import { serverAnalysisApi, serverRequest } from '../services/serverAnalysisApi';
import { ApiError, clearAccessToken } from '../services/httpClient';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { clearAnalysisSession } from '../features/account/recentAnalysis';
import type { AnalysisProgress } from '../services/contracts';

function screenFor(pathname: string): Screen {
  if (pathname.startsWith('/history')) return 'history';
  if (pathname === '/settings/login-management') return 'loginManagement';
  if (pathname.startsWith('/settings')) return 'settings';
  if (pathname.startsWith('/analyses/') && pathname.endsWith('/result')) return 'dashboard';
  if (pathname.startsWith('/analyses/') && pathname.endsWith('/failed')) return 'failed';
  if (pathname.startsWith('/analyses/')) return 'analyzing';
  return 'upload';
}
function AppShell() {
  const { user, logout } = useSession();
  const queryClient = useQueryClient();
  useEffect(() => {
    const clear = () => queryClient.clear();
    window.addEventListener('bareum:session-expired', clear);
    return () => window.removeEventListener('bareum:session-expired', clear);
  }, [queryClient]);
  const navigate = useNavigate();
  const location = useLocation();
  const [recentAnalysis, setRecentAnalysisState] = useState<RecentAnalysis | null>(() =>
    getRecentAnalysis(),
  );
  const [logoutError, setLogoutError] = useState('');
  useEffect(() => {
    const update = () => setRecentAnalysisState(getRecentAnalysis());
    window.addEventListener(RECENT_ANALYSIS_EVENT, update);
    return () => window.removeEventListener(RECENT_ANALYSIS_EVENT, update);
  }, []);
  const screen = screenFor(location.pathname);
  const moveTo = (destination: Screen) => {
    if (destination === 'settings') {
      navigate('/settings', { state: { from: location.pathname } });
      return;
    }
    if (destination === 'loginManagement') {
      navigate('/settings/login-management', { state: { from: location.pathname } });
      return;
    }
    if (destination === 'history') {
      navigate('/history');
      return;
    }
    if (destination === 'analyzing' && recentAnalysis?.status === 'analyzing') {
      navigate(`/analyses/${recentAnalysis.id}`);
      return;
    }
    if (destination === 'dashboard' && recentAnalysis?.status === 'result') {
      navigate(`/analyses/${recentAnalysis.id}/result`);
      return;
    }
    navigate(destination === 'upload' ? '/upload' : '/');
  };
  return (
    <>
      <Header
        user={user}
        screen={screen}
        hasActiveAnalysis={recentAnalysis?.status === 'analyzing'}
        hasRecentResult={recentAnalysis?.status === 'result'}
        onNavigate={moveTo}
        onLogout={async () => {
          try {
            await authApi.logout();
            queryClient.clear();
            clearAnalysisSession();
            logout();
            navigate('/login');
          } catch {
            setLogoutError('로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.');
          }
        }}
      />
      {logoutError && (
        <p className="session-error" role="alert">
          {logoutError}
        </p>
      )}
      <Outlet />
    </>
  );
}
function RequireSession() {
  const { user, isLoading } = useSession();
  if (isLoading) return <PageLoading label="로그인 상태를 확인하고 있습니다" />;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell />;
}
function LoginRoute() {
  const { login, user, isLoading } = useSession();
  const { clearDraft, setDraft } = useSignupFlow();
  const navigate = useNavigate();
  useEffect(() => clearDraft(), [clearDraft]);
  if (isLoading) return <PageLoading label="로그인 상태를 확인하고 있습니다" />;
  if (user) return <Navigate to="/upload" replace />;
  return (
    <LoginPage
      onLogin={async (credentials) => {
        const user = await authApi.login(credentials);
        clearAnalysisSession();
        login(user);
        navigate('/upload');
      }}
      onGoogleLogin={async (idToken) => {
        const result = await authApi.googleLogin(idToken);
        if (result.status === 'SIGNUP_REQUIRED') {
          setDraft({
            kind: 'google',
            signupToken: result.signupToken,
            expiresAt: result.expiresAt,
          });
          navigate('/terms');
          return;
        }
        clearAnalysisSession();
        login(result.user);
        navigate('/upload');
      }}
      onSignup={() => navigate('/signup')}
      onForgotPassword={() => navigate('/forgot-password')}
    />
  );
}
function UploadRoute() {
  const navigate = useNavigate();
  const start = useStartAnalysis();
  return (
    <>
      <UploadPage
        isPending={start.isPending}
        analysisError={start.isError}
        onAnalyze={(request) =>
          start.mutate(request, {
            onSuccess: ({ analysisId }) => {
              setRecentAnalysis({ id: analysisId, status: 'analyzing' });
              navigate(`/analyses/${analysisId}`);
            },
          })
        }
      />
    </>
  );
}
function AnalysisRoute() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const progress = useAnalysisProgress(id);
  const cancel = useCancelAnalysis();
  useEffect(() => {
    if (
      !isCancelDialogOpen &&
      (progress.data?.status === 'completed' || progress.data?.status === 'report_failed')
    ) {
      if (!env.hasApiCapability('analysis'))
        completeAnalysis({
          id,
          title: progress.data.title ?? progress.data.filename ?? '분석 보고서',
          filename: progress.data.filename ?? '분석 보고서',
          completedAt: new Date().toISOString(),
        });
      setRecentAnalysis({ id, status: 'result' });
      navigate(`/analyses/${id}/result`, { replace: true });
    }
    if (
      !isCancelDialogOpen &&
      (progress.data?.status === 'partial_failed' || progress.data?.status === 'failed')
    )
      navigate(`/analyses/${id}/failed`, { replace: true });
    if (progress.data?.status === 'canceled') navigate('/upload', { replace: true });
  }, [
    id,
    isCancelDialogOpen,
    navigate,
    progress.data?.status,
    progress.data?.title,
    progress.data?.filename,
  ]);
  if (progress.isError) return <PageError onRetry={() => progress.refetch()} />;
  const analysis = progress.data ?? {
    status: 'queued' as const,
    progress: 0,
    step: '분석 요청을 접수하고 있습니다',
  };
  const cancelError = cancel.error
    ? cancel.error instanceof ApiError &&
      ['ANALYSIS_ALREADY_COMPLETED', 'ANALYSIS-0004'].includes(cancel.error.code ?? '')
      ? '분석이 이미 완료되어 취소할 수 없습니다.'
      : '분석 취소 요청을 처리하지 못했습니다. 다시 시도해 주세요.'
    : undefined;
  return (
    <AnalysisPage
      analysis={analysis}
      cancelPending={cancel.isPending}
      cancelError={cancelError}
      onCancelDialogChange={setIsCancelDialogOpen}
      onViewResult={() => navigate(`/analyses/${id}/result`)}
      onCancel={() =>
        cancel.mutate(id, {
          onSuccess: () => navigate('/upload', { replace: true }),
        })
      }
    />
  );
}
function FailureRoute() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const progress = useAnalysisProgress(id);
  const retry = useRetryAnalysis();
  if (progress.isLoading) return <PageLoading label="실패 정보를 불러오고 있습니다" />;
  if (progress.isError || !progress.data) return <PageError onRetry={() => progress.refetch()} />;
  return (
    <FailedPage
      analysis={progress.data}
      retryPending={retry.isPending}
      retryError={retry.isError}
      onRetry={() =>
        retry.mutate(id, {
          onSuccess: ({ analysisId }) => navigate(`/analyses/${analysisId}`, { replace: true }),
        })
      }
      onPartialResult={() => navigate(`/analyses/${id}/result`)}
      onCancel={() => navigate('/upload', { replace: true })}
    />
  );
}
function SettingsRoute() {
  const { user, logout } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const destination = from && !from.startsWith('/settings') ? from : '/upload';

  const [completion, setCompletion] = useState<'password' | 'withdrawal' | null>(null);
  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    clearAccessToken();
    queryClient.clear();
    clearAnalysisSession();
    logout();
    navigate('/login', { replace: true });
  }, [logout, navigate, queryClient]);

  useEffect(() => {
    if (!completion) return;
    const timer = window.setTimeout(finish, 3000);
    return () => window.clearTimeout(timer);
  }, [completion, finish]);

  return (
    <>
      <div inert={completion !== null}>
        <SettingsPage
          onBack={() => navigate(destination, { replace: true })}
          onSaveName={(name) => authApi.updateName(name)}
          onSavePassword={(input) => authApi.changePassword(input)}
          hasPassword={user?.hasPassword ?? true}
          onPasswordChanged={() => setCompletion('password')}
          withdrawal={env.hasApiCapability('auth-session') ? withdrawalApi : undefined}
          onWithdrawalCompleted={() => setCompletion('withdrawal')}
        />
      </div>
      {completion && (
        <div className="settings-success-backdrop">
          <div
            className="settings-success-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="settings-completion-title"
          >
            <h2 id="settings-completion-title">
              {completion === 'password' ? '비밀번호가 변경되었습니다.' : '탈퇴가 완료되었습니다.'}
            </h2>
            <Button autoFocus onClick={finish}>
              확인
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
function LoginManagementRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const destination = from && !from.startsWith('/settings') ? from : '/upload';
  return <LoginManagementPage onBack={() => navigate(destination, { replace: true })} />;
}
function HistoryRoute() {
  return env.hasApiCapability('analysis') ? <LiveHistoryRoute /> : <PreviewHistoryRoute />;
}
function LiveHistoryRoute() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(keyword.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const query = useQuery({
    queryKey: ['result-reports', search, page],
    queryFn: ({ signal }) => serverAnalysisApi.history(search, page, signal),
  });
  if (query.data && page > Math.max(1, query.data.totalPages))
    setPage(Math.max(1, query.data.totalPages));
  return (
    <>
      {query.isError && <PageError onRetry={() => query.refetch()} />}
      {query.isFetching && (
        <p className="page" role="status">
          분석 기록을 불러오고 있습니다.
        </p>
      )}
      <AnalysisHistoryPage
        records={(query.data?.items ?? []).map((item) => ({
          id: item.resultReportId,
          analysisId: item.analysisId,
          reportId: item.reportId,
          title: item.filename,
          displayTitle: item.filename,
          filename: item.filename,
          completedAt: item.generatedAt,
        }))}
        onSearch={setKeyword}
        pagination={{ page, totalPages: query.data?.totalPages ?? 0, onChange: setPage }}
        onOpen={(record) => {
          setRecentAnalysis({
            id: record.analysisId!,
            status: 'result',
            filename: record.filename,
            reportId: record.reportId,
          });
          navigate(`/analyses/${record.analysisId}/result?report=1`);
        }}
        onDelete={async (record) => {
          await serverRequest(`/reports/${record.reportId}`, { method: 'DELETE' });
          await queryClient.invalidateQueries({ queryKey: ['result-reports'] });
          queryClient.removeQueries({ queryKey: analysisKeys.all });
          const recent = getRecentAnalysis();
          if (recent?.id === record.analysisId || recent?.reportId === record.reportId)
            clearAnalysisSession();
        }}
      />
    </>
  );
}
function PreviewHistoryRoute() {
  const [records, setRecords] = useState(() => {
    ensureAnalysisHistoryDemo();
    return getAnalysisRecords();
  });
  return (
    <AnalysisHistoryPage
      records={records}
      onDelete={(record) => {
        deleteAnalysisRecord(record.id);
        setRecords(getAnalysisRecords());
      }}
    />
  );
}
function ResultRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  const retry = useRetryAnalysis();
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const query = useAnalysisResult(id);
  const progress = queryClient.getQueryData<AnalysisProgress>(analysisKeys.progress(id));
  const reportGenerationFailed =
    query.data?.reportGenerationFailed ||
    (progress?.checks?.some(
      (check) => check.id === 'report-generation' && check.status === 'failed',
    ) ??
      false);
  if (query.isLoading) return <PageLoading label="분석 결과를 불러오고 있습니다" />;
  if (query.isError || !query.data) return <PageError onRetry={() => query.refetch()} />;
  return (
    <ResultPage
      key={id}
      result={query.data}
      reportGenerationFailed={reportGenerationFailed}
      openReportInitially={new URLSearchParams(location.search).get('report') === '1'}
      onRetryReport={() =>
        retry.mutate(id, {
          onSuccess: ({ analysisId }) => {
            setRecentAnalysis({ id: analysisId, status: 'analyzing' });
            navigate(`/analyses/${analysisId}`);
          },
        })
      }
      retryPending={retry.isPending}
      retryError={retry.isError}
    />
  );
}
export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/forgot-password" element={<PasswordResetPage />} />
      <Route element={<RequireSession />}>
        <Route path="/upload" element={<UploadRoute />} />
        <Route path="/settings" element={<SettingsRoute />} />
        <Route path="/settings/login-management" element={<LoginManagementRoute />} />
        <Route path="/history" element={<HistoryRoute />} />
        <Route path="/history/:reportId" element={<Navigate to="/history" replace />} />
        <Route path="/analyses/:id" element={<AnalysisRoute />} />
        <Route path="/analyses/:id/failed" element={<FailureRoute />} />
        <Route path="/analyses/:id/result" element={<ResultRoute />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
