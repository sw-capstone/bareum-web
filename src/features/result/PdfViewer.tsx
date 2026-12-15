import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { serverAnalysisApi } from '../../services/serverAnalysisApi';
import type { Issue } from '../../types';
import { projectPdfHighlight } from './pdfCoordinates';
import { Button } from '../../components/ui';

export function PdfViewer({
  reportId,
  issues,
  selected,
  navigationKey = 0,
  zoom,
  showToc,
  onIssue,
}: {
  reportId: string;
  issues: Issue[];
  selected: string | null;
  navigationKey?: number;
  zoom: number;
  showToc: boolean;
  onIssue: (issue: Issue) => void;
}) {
  const preview = useQuery({
    queryKey: ['report-preview', reportId],
    queryFn: ({ signal }) => serverAnalysisApi.preview(reportId, signal),
    refetchInterval: (q) =>
      q.state.data
        ? Math.max(1000, Date.parse(q.state.data.expiresAt) - Date.now() - 30_000)
        : false,
  });
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const [outline, setOutline] = useState<
    { title: string; dest: string | unknown[] | null; depth: number }[]
  >([]);
  useEffect(() => {
    if (!preview.data) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    const url = preview.data.pdfUrl;
    void import('pdfjs-dist')
      .then(async (lib) => {
        if (disposed) return;
        setError('');
        lib.GlobalWorkerOptions.workerSrc = workerUrl;
        const task = lib.getDocument({
          url,
          withCredentials: false,
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
          wasmUrl: '/pdfjs/wasm/',
        });
        destroy = () => {
          void task.destroy();
        };
        const document = await task.promise;
        if (!disposed) {
          setPdf(document);
          const flatten = (
            items: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>,
            depth = 0,
          ): { title: string; dest: string | unknown[] | null; depth: number }[] =>
            items.flatMap((item) => [
              { title: item.title, dest: item.dest, depth },
              ...flatten(item.items, depth + 1),
            ]);
          void document
            .getOutline()
            .then((items) => {
              if (!disposed) setOutline(items ? flatten(items) : []);
            })
            .catch(() => {
              if (!disposed) setOutline([]);
            });
        }
      })
      .catch(() => {
        if (!disposed) setError('PDF를 불러오지 못했습니다. 다시 시도해 주세요.');
      });
    return () => {
      disposed = true;
      destroy?.();
    };
  }, [preview.data, reloadAttempt]);
  const focusSelection = useCallback(() => {
    const scroller = container.current;
    const issue = issues.find((item) => item.id === selected);
    const first = issue?.pdfHighlights?.[0];
    if (!scroller || !first) return;
    const page = scroller.querySelector<HTMLElement>(`[data-pdf-page="${first.page}"]`);
    const target =
      page?.querySelector<HTMLElement>(`[data-pdf-highlight-id="${issue.id}"]`) ?? page;
    if (!target) return;
    scroller.scrollTo({
      top:
        scroller.scrollTop +
        target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top -
        40,
      behavior: 'smooth',
    });
  }, [selected, issues]);
  useEffect(() => {
    focusSelection();
  }, [focusSelection, pdf, navigationKey]);
  const onPageReady = useCallback(
    (page: number) => {
      if (issues.find((item) => item.id === selected)?.pdfHighlights?.[0]?.page === page)
        focusSelection();
    },
    [focusSelection, issues, selected],
  );
  const scrollTo = (page: number) => {
    const scroller = container.current;
    const target = scroller?.querySelector<HTMLElement>(`[data-pdf-page="${page}"]`);
    if (scroller && target)
      scroller.scrollTo({
        top:
          scroller.scrollTop +
          target.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top,
        behavior: 'smooth',
      });
  };
  async function goToBookmark(dest: string | unknown[] | null) {
    if (!pdf || !dest) return;
    try {
      const destination = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
      const ref = destination?.[0];
      const index =
        typeof ref === 'number'
          ? ref
          : ref && typeof ref === 'object' && 'num' in ref && 'gen' in ref
            ? await pdf.getPageIndex(ref as { num: number; gen: number })
            : null;
      if (index !== null) scrollTo(index + 1);
    } catch {
      /* Some PDF bookmarks point outside this document. */
    }
  }
  return (
    <div className="pdf-viewer" ref={container}>
      {showToc && pdf && (
        <nav className="pdf-page-nav" aria-label="PDF 페이지 목차">
          {outline.length
            ? outline.map((item, i) => (
                <button
                  key={i}
                  style={{ marginLeft: item.depth * 12 }}
                  onClick={() => void goToBookmark(item.dest)}
                >
                  {item.title}
                </button>
              ))
            : Array.from({ length: pdf.numPages }, (_, i) => (
                <button key={i} onClick={() => scrollTo(i + 1)}>
                  {i + 1}페이지
                </button>
              ))}
        </nav>
      )}
      {preview.isError || error ? (
        <div className="result-report-message" role="alert">
          {error || '문서 미리보기를 불러오지 못했습니다.'}
          <Button
            onClick={() => {
              setPdf(null);
              void preview.refetch().then(() => setReloadAttempt((current) => current + 1));
            }}
          >
            다시 불러오기
          </Button>
        </div>
      ) : !pdf ? (
        <p role="status">PDF 문서를 불러오고 있습니다.</p>
      ) : (
        Array.from({ length: pdf.numPages }, (_, i) => (
          <PdfPage
            key={`${preview.data?.pdfUrl}-${i}`}
            pdf={pdf}
            number={i + 1}
            issues={issues}
            selected={selected}
            zoom={zoom}
            onIssue={onIssue}
            onReady={onPageReady}
          />
        ))
      )}
    </div>
  );
}
function PdfPage({
  pdf,
  number,
  issues,
  selected,
  zoom,
  onIssue,
  onReady,
}: {
  pdf: PDFDocumentProxy;
  onReady: (page: number) => void;
  number: number;
  issues: Issue[];
  selected: string | null;
  zoom: number;
  onIssue: (issue: Issue) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [width, setWidth] = useState(800);
  const [error, setError] = useState(false);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVisible(true);
      },
      { rootMargin: '800px' },
    );
    observer.observe(element);
    const resize = new ResizeObserver(() => setWidth(element.parentElement?.clientWidth ?? 800));
    resize.observe(element.parentElement!);
    return () => {
      observer.disconnect();
      resize.disconnect();
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (visible)
      void pdf
        .getPage(number)
        .then((p) => {
          if (active) setPage(p);
        })
        .catch(() => {
          if (active) setError(true);
        });
    return () => {
      active = false;
    };
  }, [pdf, number, visible]);
  const viewport = page?.getViewport({
    scale: Math.max(0.1, (((width - 32) / page.getViewport({ scale: 1 }).width) * zoom) / 100),
  });
  useEffect(() => {
    if (!page || !viewport || !canvas.current) return;
    const target = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    target.width = Math.ceil(viewport.width * ratio);
    target.height = Math.ceil(viewport.height * ratio);
    const task = page.render({ canvas: target, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
    void task.promise
      .then(() => onReady(number))
      .catch((e) => {
        if (e.name !== 'RenderingCancelledException') setError(true);
      });
    return () => task.cancel();
    // The viewport depends only on these scalar dimensions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, width, zoom, onReady, number]);
  return (
    <div
      ref={host}
      data-pdf-page={number}
      className="pdf-page"
      style={{ width: viewport?.width ?? '100%', minHeight: viewport?.height ?? 1000 }}
    >
      {error && <p role="alert">{number}페이지를 표시하지 못했습니다.</p>}
      <canvas
        ref={canvas}
        aria-label={`업로드 문서 ${number}페이지`}
        style={{ width: viewport?.width, height: viewport?.height }}
      />
      {page &&
        viewport &&
        issues.flatMap((issue) =>
          (issue.pdfHighlights ?? [])
            .filter((h) => h.page === number)
            .map((h, index) => {
              // Server coordinates start at the unrotated top left; PDF.js uses bottom left.
              const position = projectPdfHighlight(h.bbox, page.view, viewport.transform);
              return (
                <button
                  key={`${issue.id}-${index}`}
                  data-pdf-highlight-id={issue.id}
                  aria-label={`${issue.title} 위치`}
                  className={`pdf-highlight ${issue.level}${selected === issue.id ? ' is-selected' : ''}`}
                  style={position}
                  aria-pressed={selected === issue.id}
                  title={`${issue.title} · ${h.precision === 'cell' ? '표 셀' : '문단'} 위치`}
                  onClick={() => onIssue(issue)}
                />
              );
            }),
        )}
    </div>
  );
}
