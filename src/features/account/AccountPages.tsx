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
}: {
  records: AnalysisRecord[];
  onDelete: (record: AnalysisRecord) => void;
}) {
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<AnalysisRecord | null>(null);
  const filteredRecords = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('ko-KR');
    return [...records]
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
      .filter(
        (record) =>
          !keyword ||
          `${recordName(record)} ${record.filename}`.toLocaleLowerCase('ko-KR').includes(keyword),
      );
  }, [records, query]);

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
            onChange={(event) => setQuery(event.target.value)}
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
                <div className="history-entry-main">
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
                </div>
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
      {pendingDelete && (
        <DeleteHistoryModal
          title="분석 기록을 삭제하시겠습니까?"
          description="선택한 결과 리포트 한 건이 삭제되며 복구할 수 없습니다."
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            onDelete(pendingDelete);
            setPendingDelete(null);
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
}: {
  title: string;
  description: string;
  onClose: () => void;
  onConfirm: () => void;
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
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose}>
          닫기
        </Button>
        <Button variant="danger" onClick={onConfirm}>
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
