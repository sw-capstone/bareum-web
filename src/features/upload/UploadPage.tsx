import { useRef, type ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  LoaderCircle,
  RotateCcw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Button } from '../../components/ui';
import { useDocumentUpload } from '../../hooks/useDocumentUpload';
import type { AnalysisRequest } from '../../services/analysisApi';

export function UploadPage({
  onAnalyze,
  isPending,
  analysisError,
}: {
  onAnalyze: (request: AnalysisRequest) => void;
  isPending?: boolean;
  analysisError?: boolean;
}) {
  const { state, dispatch, selectFile, removeFile, retryUpload, isValid, createRequest } =
    useDocumentUpload();
  const input = useRef<HTMLInputElement>(null);
  const isProcessing = state.fileStatus === 'processing';
  const uploadFailed = state.fileStatus === 'failed';
  const analyze = () => isValid && onAnalyze(createRequest());

  return (
    <main className="page upload-page">
      <div className="page-heading">
        <h1>공공보고서 검토</h1>
        <p>검토할 보고서 파일을 올려주세요.</p>
      </div>
      <section className="upload-card">
        <div className="document-config">
          <label className="select-field">
            <span>문서 유형</span>
            <select
              value={state.documentType}
              disabled={Boolean(state.file)}
              onChange={(event) => dispatch({ type: 'documentType', value: event.target.value })}
            >
              <option>계획 보고서</option>
              <option>결과 보고서</option>
            </select>
          </label>
          <small>문서 유형을 선택한 뒤 파일을 올려주세요.</small>
        </div>
        {!state.file ? (
          <>
            <input
              ref={input}
              hidden
              type="file"
              accept=".hwpx,.docx,.pdf"
              onChange={(event) => {
                selectFile(event.target.files);
                event.target.value = '';
              }}
            />
            <button
              type="button"
              className={`dropzone ${state.isDragging ? 'drag' : ''}`}
              onClick={() => input.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDragEnter={() => dispatch({ type: 'drag', value: true })}
              onDragLeave={() => dispatch({ type: 'drag', value: false })}
              onDrop={(event) => {
                event.preventDefault();
                dispatch({ type: 'drag', value: false });
                selectFile(event.dataTransfer.files);
              }}
            >
              <span className="drop-icon">
                <UploadCloud />
              </span>
              <h2>파일을 이곳에 올려주세요</h2>
              <p>HWPX, DOCX, PDF · 최대 20MB · 최대 60페이지</p>
              <span className="dropzone-hint">영역을 선택해 파일 찾기</span>
            </button>
            {state.fileError && (
              <NoticeCard title="파일 업로드에 실패했습니다." tone="error">
                <p>{state.fileError}</p>
                <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>
                  <RotateCcw /> 다시 업로드
                </Button>
              </NoticeCard>
            )}
          </>
        ) : (
          <div className={`uploaded-file ${isProcessing ? 'is-processing' : ''}`}>
            <span className="file-icon">
              <FileText />
            </span>
            <div>
              <strong>{state.uploadedReport?.filename ?? state.file.name}</strong>
              <p
                className={`file-status ${isProcessing ? 'processing' : uploadFailed ? 'failed' : 'completed'}`}
              >
                {isProcessing ? (
                  <LoaderCircle className="spinner" />
                ) : uploadFailed ? (
                  <AlertCircle />
                ) : (
                  <CheckCircle2 />
                )}
                {isProcessing ? '문서 업로드 중' : uploadFailed ? '업로드 실패' : '업로드 완료'}{' '}
                <span>·</span> {(state.file.size / 1024 / 1024).toFixed(2)}MB
              </p>
              {isProcessing && (
                <small>문서를 업로드하고 PDF로 변환하고 있습니다. 잠시만 기다려 주세요.</small>
              )}
            </div>
            <Button variant="tertiary" onClick={removeFile} disabled={isProcessing}>
              <Trash2 /> 삭제
            </Button>
          </div>
        )}

        {uploadFailed && state.fileError && (
          <NoticeCard title="파일 업로드에 실패했습니다." tone="error">
            <p>{state.fileError}</p>
            <Button variant="secondary" size="sm" onClick={retryUpload}>
              <RotateCcw /> 다시 업로드
            </Button>
          </NoticeCard>
        )}

        {analysisError && (
          <NoticeCard title="분석 요청을 시작하지 못했습니다." tone="error">
            <p>입력한 내용은 그대로 유지됩니다. 잠시 후 다시 시도해 주세요.</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={analyze}
              disabled={!isValid || isPending}
            >
              <RotateCcw /> 다시 시도
            </Button>
          </NoticeCard>
        )}

        <div className="submit-row">
          <p>검토 결과는 참고용이며 사람의 확인이 필요합니다.</p>
          <Button size="lg" disabled={!isValid || isPending || isProcessing} onClick={analyze}>
            {isPending ? '분석 요청 중…' : isProcessing ? '문서 업로드 중…' : '분석 시작'}
          </Button>
        </div>
      </section>
    </main>
  );
}

function NoticeCard({
  title,
  tone,
  children,
}: {
  title: string;
  tone: 'error' | 'warning';
  children: ReactNode;
}) {
  return (
    <aside className={`upload-notice ${tone}`} role="alert">
      <AlertCircle />
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </aside>
  );
}
