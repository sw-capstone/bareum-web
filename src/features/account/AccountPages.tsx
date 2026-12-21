import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileCheck2,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { getReportDisplayName, type AnalysisRecord } from './recentAnalysis';

const recordName = (record: AnalysisRecord) =>
  record.displayTitle ?? getReportDisplayName(record.title);

export function LoginManagementPage({ onBack }: { onBack: () => void }) {
  return (
    <main className="page account-page">
      <div className="page-heading">
        <h1>구글 로그인 관리</h1>
        <p>바름에 연결된 로그인 계정을 확인하고 관리합니다.</p>
      </div>
      <section className="upload-card account-card">
        <div className="account-provider-icon">
          <ShieldCheck />
        </div>
        <div>
          <h2>Google 계정 연결 준비 중</h2>
          <p>현재 계정 연결 기능은 지원하지 않습니다.</p>
        </div>
        <Button size="sm" variant="secondary" disabled>
          <ExternalLink /> Google에서 관리
        </Button>
      </section>
      <Button variant="tertiary" onClick={onBack}>
        이전 화면으로
      </Button>
    </main>
  );
}

export function AnalysisHistoryPage({
  records,
  onDelete,
  onOpen,
  pagination,
  onSearch,
}: {
  records: AnalysisRecord[];
  onDelete: (record: AnalysisRecord) => void | Promise<void>;
  onOpen?: (record: AnalysisRecord) => void;
  pagination?: { page: number; totalPages: number; onChange: (page: number) => void };
  onSearch?: (keyword: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<AnalysisRecord | null>(null);
  const filteredRecords = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('ko-KR');
    return [...records]
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
      .filter(
        (record) =>
          onSearch ||
          !keyword ||
          `${recordName(record)} ${record.filename}`.toLocaleLowerCase('ko-KR').includes(keyword),
      );
  }, [records, query, onSearch]);

  return (
    <main className="page account-page history-page">
      <div className="page-heading history-heading">
        <div>
          <h1>내 분석 기록</h1>
        </div>
        <label className="history-search">
          <Search aria-hidden="true" />
          <span className="sr-only">보고서 검색</span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              onSearch?.(event.target.value);
            }}
            placeholder="보고서명 또는 파일명 검색"
          />
        </label>
      </div>
      <section className="history-surface" aria-live="polite">
        {filteredRecords.length ? (
          <div className="history-grid">
            {filteredRecords.map((record) => (
              <article className="history-entry" key={record.id}>
                <button
                  className="history-delete"
                  aria-label={`${recordName(record)} 기록 삭제`}
                  onClick={() => setPendingDelete(record)}
                >
                  <Trash2 />
                </button>
                <button
                  type="button"
                  className="history-entry-main history-entry-open"
                  onClick={() => onOpen?.(record)}
                  disabled={!onOpen}
                >
                  <span className="history-entry-preview">
                    <FileCheck2 />
                    <span>RESULT</span>
                  </span>
                  <span className="history-entry-copy">
                    <strong title={recordName(record)}>{recordName(record)}</strong>
                    <small title={record.filename}>{record.filename}</small>
                    <span>
                      <CheckCircle2 /> {formatHistoryDate(record.completedAt)} ·{' '}
                      {formatHistoryTime(record.completedAt)}
                    </span>
                  </span>
                  <b>결과 리포트</b>
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="history-empty">
            {query ? <Search /> : <Clock3 />}
            <h2>{query ? '검색 결과가 없습니다' : '아직 저장된 분석 기록이 없습니다'}</h2>
            <p>
              {query
                ? '다른 보고서명이나 파일명으로 검색해 주세요.'
                : '분석과 결과 리포트 생성이 완료되면 이곳에 기록됩니다.'}
            </p>
          </div>
        )}
      </section>
      {pagination && pagination.totalPages > 0 && (
        <nav className="history-pagination" aria-label="분석 기록 페이지">
          <Button
            variant="secondary"
            disabled={pagination.page <= 1}
            onClick={() => pagination.onChange(pagination.page - 1)}
          >
            이전
          </Button>
          <span>
            {pagination.page} / {pagination.totalPages} 페이지
          </span>
          <Button
            variant="secondary"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => pagination.onChange(pagination.page + 1)}
          >
            다음
          </Button>
        </nav>
      )}
      {pendingDelete && (
        <DeleteHistoryModal
          title="분석 기록을 삭제하시겠습니까?"
          description="해당 업로드의 결과 리포트와 실패 후 다시 분석한 기록이 함께 삭제되며 복구할 수 없습니다."
          pending={deleting}
          error={deleteError}
          onClose={() => {
            if (!deleting) setPendingDelete(null);
          }}
          onConfirm={async () => {
            setDeleting(true);
            setDeleteError('');
            try {
              await onDelete(pendingDelete);
              setPendingDelete(null);
            } catch {
              setDeleteError(
                '기록을 삭제하지 못했습니다. 진행 중인 분석이 있는지 확인하고 다시 시도해 주세요.',
              );
            } finally {
              setDeleting(false);
            }
          }}
        />
      )}
    </main>
  );
}

function DeleteHistoryModal({
  title,
  description,
  onClose,
  onConfirm,
  pending,
  error,
}: {
  title: string;
  description: string;
  onClose: () => void;
  onConfirm: () => void;
  pending?: boolean;
  error?: string;
}) {
  return (
    <Modal label={title} onClose={onClose} className="history-delete-modal">
      <div className="history-delete-message">
        <span>
          <AlertTriangle />
        </span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          닫기
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={pending}>
          <Trash2 /> 삭제하기
        </Button>
      </div>
    </Modal>
  );
}

function formatHistoryDate(value: string) {
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(value));
}

function formatHistoryTime(value: string) {
  return new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' }).format(
    new Date(value),
  );
}
